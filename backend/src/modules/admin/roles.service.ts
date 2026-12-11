import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma.service';
import { AuthenticatedUser } from '../auth/auth.types';
import { ROLE_MODULES } from '../auth/access-policy';
import { SaveRoleDto } from './roles.dto';

@Injectable()
export class RolesService {
  constructor(private readonly prisma: PrismaService) {}
  private admin(actor: AuthenticatedUser) {
    if (actor.role.key !== 'ADMIN') throw new ForbiddenException('Admin access is required.');
  }
  async list(actor: AuthenticatedUser) {
    this.admin(actor);
    return { modules: ROLE_MODULES, roles: await this.prisma.role.findMany({ include: { grants: true, _count: { select: { users: true } } }, orderBy: [{ isSystem: 'desc' }, { name: 'asc' }] }) };
  }
  validate(dto: SaveRoleDto) {
    if (!dto.name.trim()) throw new BadRequestException('Enter a role name.');
    const seen = new Set<string>();
    for (const grant of dto.grants) {
      const module = ROLE_MODULES.find(m => m.key === grant.moduleKey);
      if (!module || seen.has(grant.moduleKey) || !module.scopes.includes(grant.scope)) throw new BadRequestException('Invalid or duplicate module or visibility.');
      seen.add(grant.moduleKey);
      if (grant.actions.some(a => !module.actions.includes(a)) || (grant.actions.length && !grant.actions.includes('view'))) throw new BadRequestException('Actions require View and must belong to the module.');
      if (grant.actions.length && (('adminOnly' in module && module.adminOnly) || ('adminActions' in module && grant.actions.some(a => module.adminActions?.includes(a))))) throw new BadRequestException('Protected permissions cannot be assigned to custom roles.');
    }
  }
  async save(actor: AuthenticatedUser, dto: SaveRoleDto, id?: string) {
    this.admin(actor); this.validate(dto);
    try {
      return await this.prisma.$transaction(async tx => {
        const before = id ? await tx.role.findUnique({ where: { id }, include: { grants: true } }) : null;
        if (id && !before) throw new NotFoundException('Role not found.');
        if (before?.isSystem || before && ['ADMIN', 'MANAGER', 'MEMBER'].includes(before.key)) throw new BadRequestException('System roles retain their existing access and cannot be changed.');
        const data = { name: dto.name.trim(), description: dto.description?.trim() || null, active: dto.active ?? true };
        const role = id ? await tx.role.update({ where: { id }, data }) : await tx.role.create({ data: { ...data, key: `CUSTOM_${randomUUID()}` } });
        await tx.roleGrant.deleteMany({ where: { roleId: role.id } });
        if (dto.grants.length) await tx.roleGrant.createMany({ data: dto.grants.map(g => ({ roleId: role.id, moduleKey: g.moduleKey, scope: g.scope, actions: g.actions })) });
        await tx.auditEvent.create({ data: { actorId: actor.id, action: id ? 'ROLE_UPDATED' : 'ROLE_CREATED', entityType: 'Role', entityId: role.id, details: { before, after: { ...data, grants: dto.grants } } as unknown as Prisma.InputJsonValue } });
        return { ...role, grants: dto.grants };
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw new ConflictException('A role with this name already exists.');
      throw error;
    }
  }
  async duplicate(actor: AuthenticatedUser, id: string, name: string) {
    this.admin(actor);
    const source = await this.prisma.role.findUnique({ where: { id }, include: { grants: true } });
    if (!source) throw new NotFoundException('Role not found.');
    // System-role legacy levels are not translated into unconfirmed action definitions.
    if (source.isSystem) throw new BadRequestException('Duplicate a custom role. System roles use protected legacy policies.');
    return this.save(actor, { name, description: source.description ?? '', active: true, grants: source.grants.map(g => ({ moduleKey: g.moduleKey, actions: g.actions as string[], scope: g.scope as 'OWN' | 'TEAM' | 'ALL' })) });
  }
}
