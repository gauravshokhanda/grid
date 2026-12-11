import { ConflictException, Injectable, NotFoundException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { Prisma, UserStatus } from '@prisma/client';
import { hash } from 'bcryptjs';
import { AuthenticatedUser } from '../auth/auth.types';
import { PrismaService } from '../prisma.service';
import { CreateUserDto, UpdateUserDto } from './users.dto';

const userSelect = {
  id: true, email: true, phone: true, displayName: true, status: true, roleId: true,
  officeId: true, managerId: true, isFieldBased: true, createdAt: true, updatedAt: true,
  role: { select: { id: true, key: true, name: true } },
  office: { select: { id: true, name: true } },
  manager: { select: { id: true, displayName: true } },
} satisfies Prisma.UserSelect;

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async options() {
    const [roles, offices, members] = await Promise.all([
      this.prisma.role.findMany({ where: { active: true }, select: { id: true, key: true, name: true }, orderBy: { name: 'asc' } }),
      this.prisma.office.findMany({ where: { active: true }, select: { id: true, name: true }, orderBy: { name: 'asc' } }),
      this.prisma.user.findMany({ where: { status: UserStatus.ACTIVE }, select: { id: true, displayName: true }, orderBy: { displayName: 'asc' } }),
    ]);
    return { roles, offices, managers: members };
  }

  async list(q?: string, status?: string) {
    const where: Prisma.UserWhereInput = {};
    const term = q?.trim();
    if (term) where.OR = [
      { displayName: { contains: term } }, { email: { contains: term } }, { phone: { contains: term } },
    ];
    if (status && Object.values(UserStatus).includes(status as UserStatus)) where.status = status as UserStatus;
    return this.prisma.user.findMany({ where, select: userSelect, orderBy: [{ status: 'asc' }, { displayName: 'asc' }] });
  }

  async create(actor: AuthenticatedUser, dto: CreateUserDto) {
    if (actor.role.key !== 'ADMIN') throw new ForbiddenException('Admin access is required.');
    const email = dto.email.trim().toLowerCase();
    const duplicate = await this.prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (duplicate) throw new ConflictException('A user with this email already exists.');
    await this.validateAssignments(dto.roleId, dto.officeId, dto.managerId);
    const passwordHash = await hash(dto.password, 12);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const user = await tx.user.create({ data: {
          email, passwordHash, displayName: dto.displayName.trim(), roleId: dto.roleId,
          phone: dto.phone?.trim() || null, officeId: dto.officeId || null, managerId: dto.managerId || null,
          isFieldBased: dto.isFieldBased ?? false,
          status: UserStatus.ACTIVE,
        }, select: userSelect });
        await tx.auditEvent.create({ data: { actorId: actor.id, action: 'USER_CREATED', entityType: 'User', entityId: user.id, details: { email, roleId: dto.roleId } } });
        return user;
      });
    } catch (error) { this.rethrowUnique(error); }
  }

  async update(actor: AuthenticatedUser, id: string, dto: UpdateUserDto) {
    if (actor.role.key !== 'ADMIN') throw new ForbiddenException('Admin access is required.');
    const existing = await this.prisma.user.findUnique({ where: { id }, select: { id: true, status: true, role: { select: { key: true } } } });
    if (!existing) throw new NotFoundException('User was not found.');
    await this.validateAssignments(dto.roleId, dto.officeId, dto.managerId, id);
    if (existing.role.key === 'ADMIN' && (dto.status !== undefined && dto.status !== UserStatus.ACTIVE || dto.roleId !== undefined)) {
      const nextRole = dto.roleId ? await this.prisma.role.findUnique({ where: { id: dto.roleId }, select: { key: true } }) : { key: 'ADMIN' };
      if (nextRole?.key !== 'ADMIN' || dto.status !== UserStatus.ACTIVE && dto.status !== undefined) {
        const activeAdminsLeft = await this.prisma.user.count({ where: { id: { not: id }, status: UserStatus.ACTIVE, role: { key: 'ADMIN' } } });
        if (activeAdminsLeft === 0) throw new BadRequestException('At least one active Admin account must remain.');
      }
    }
    const data: Prisma.UserUpdateInput = {};
    if (dto.email !== undefined) data.email = dto.email.trim().toLowerCase();
    if (dto.password !== undefined) data.passwordHash = await hash(dto.password, 12);
    if (dto.displayName !== undefined) data.displayName = dto.displayName.trim();
    if (dto.phone !== undefined) data.phone = dto.phone?.trim() || null;
    if (dto.status !== undefined) data.status = dto.status;
    if (dto.isFieldBased !== undefined) data.isFieldBased = dto.isFieldBased;
    if (dto.roleId !== undefined) data.role = { connect: { id: dto.roleId } };
    if (dto.officeId !== undefined) data.office = dto.officeId ? { connect: { id: dto.officeId } } : { disconnect: true };
    if (dto.managerId !== undefined) data.manager = dto.managerId ? { connect: { id: dto.managerId } } : { disconnect: true };
    return this.prisma.$transaction(async (tx) => {
      await this.protectAdmin(tx, id, dto.roleId, dto.status);
      const user = await tx.user.update({ where: { id }, data, select: userSelect });
      await tx.auditEvent.create({ data: { actorId: actor.id, action: 'USER_UPDATED', entityType: 'User', entityId: id, details: { changedFields: Object.keys(dto).filter((key) => key !== 'password'), ...(dto.roleId ? { assignedRoleId: dto.roleId } : {}) } } });
      return user;
    }).catch((error) => this.rethrowUnique(error));
  }

  async setStatus(actor: AuthenticatedUser, id: string, status: UserStatus) {
    if (actor.role.key !== 'ADMIN') throw new ForbiddenException('Admin access is required.');
    if (actor.id === id && status !== UserStatus.ACTIVE) throw new BadRequestException('You cannot deactivate your own account.');
    const existing = await this.prisma.user.findUnique({ where: { id }, include: { role: true } });
    if (!existing) throw new NotFoundException('User was not found.');
    if (existing.role.key === 'ADMIN' && status !== UserStatus.ACTIVE) {
      const activeAdmins = await this.prisma.user.count({ where: { status: UserStatus.ACTIVE, role: { key: 'ADMIN' } } });
      if (activeAdmins <= 1) throw new BadRequestException('At least one active Admin account must remain.');
    }
    return this.prisma.$transaction(async (tx) => {
      await this.protectAdmin(tx, id, undefined, status);
      const user = await tx.user.update({ where: { id }, data: { status }, select: userSelect });
      await tx.auditEvent.create({ data: { actorId: actor.id, action: status === UserStatus.ACTIVE ? 'USER_ACTIVATED' : 'USER_DEACTIVATED', entityType: 'User', entityId: id } });
      return user;
    });
  }

  private async protectAdmin(tx: Prisma.TransactionClient, id: string, roleId?: string, status?: UserStatus) {
    // Serialize Admin membership changes, including concurrent demotions.
    await tx.$queryRaw`SELECT id FROM Role WHERE \`key\` = 'ADMIN' FOR UPDATE`;
    const current = await tx.user.findUnique({ where: { id }, include: { role: true } });
    const nextRole = roleId ? await tx.role.findUnique({ where: { id: roleId } }) : current?.role;
    if (!nextRole || !nextRole.active && (roleId !== undefined || status === UserStatus.ACTIVE)) throw new BadRequestException('Select an active role.');
    if (current?.role.key === 'ADMIN' && current.status === UserStatus.ACTIVE && (nextRole.key !== 'ADMIN' || status && status !== UserStatus.ACTIVE)) {
      const remaining = await tx.user.count({ where: { id: { not: id }, status: UserStatus.ACTIVE, role: { key: 'ADMIN' } } });
      if (!remaining) throw new BadRequestException('At least one active Admin account must remain.');
    }
  }

  private rethrowUnique(error: unknown): never {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw new ConflictException('A user with one of these details already exists.');
    throw error;
  }

  private async validateAssignments(roleId?: string, officeId?: string | null, managerId?: string | null, userId?: string) {
    if (roleId && !await this.prisma.role.findUnique({ where: { id: roleId }, select: { id: true, active: true } }).then(role => role && role.active !== false)) {
      throw new BadRequestException('Select an active role.');
    }
    if (officeId && !await this.prisma.office.findFirst({ where: { id: officeId, active: true }, select: { id: true } })) {
      throw new BadRequestException('Select an active office.');
    }
    if (managerId && managerId === userId) throw new BadRequestException('A user cannot report to themselves.');
    if (managerId) {
      let manager = await this.prisma.user.findUnique({ where: { id: managerId }, select: { id: true, status: true, managerId: true } });
      if (!manager || manager.status !== UserStatus.ACTIVE) throw new BadRequestException('Select an active reporting manager.');
      const visited = new Set<string>();
      while (manager) {
        if (manager.id === userId) throw new BadRequestException('This reporting line would create a management cycle.');
        if (visited.has(manager.id)) throw new BadRequestException('The selected reporting line already contains a cycle.');
        visited.add(manager.id);
        manager = manager.managerId
          ? await this.prisma.user.findUnique({ where: { id: manager.managerId }, select: { id: true, status: true, managerId: true } })
          : null;
      }
    }
  }
}
