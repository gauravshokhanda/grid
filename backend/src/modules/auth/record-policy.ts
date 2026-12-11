import { ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { AuthenticatedUser } from './auth.types';
import { can, isCustom, recordScope } from './access-policy';

export async function ownerIds(prisma: PrismaService, actor: AuthenticatedUser, module: string): Promise<string[] | undefined> {
  const scope = recordScope(actor, module);
  if (scope === 'ALL') return undefined;
  if (scope === 'OWN') return [actor.id];
  const members = await prisma.user.findMany({ where: { managerId: actor.id, status: 'ACTIVE' }, select: { id: true } });
  return [actor.id, ...members.map(m => m.id)];
}
export async function customLeadFilter(prisma: PrismaService, actor: AuthenticatedUser, module?: string) {
  const filters = [];
  for (const type of ['INDUSTRIAL', 'RETAIL', 'TEAAS'] as const) {
    const key = `${type}_LEADS`;
    if (!can(actor, key)) continue;
    const ids = await ownerIds(prisma, actor, key);
    const outerIds = module ? await ownerIds(prisma, actor, module) : undefined;
    filters.push({ leadType: type, AND: [...(ids ? [{ ownerId: { in: ids } }] : []), ...(outerIds ? [{ ownerId: { in: outerIds } }] : [])] });
  }
  return { OR: filters };
}
export async function requireAssignment(prisma: PrismaService, actor: AuthenticatedUser, module: string, ids: string[]) {
  if (!isCustom(actor) || !ids.length) return;
  if (!can(actor, module, 'assign')) throw new ForbiddenException('Assign permission is required.');
  const allowed = await ownerIds(prisma, actor, module);
  if (allowed && ids.some(id => !allowed.includes(id))) throw new ForbiddenException('Assignment is outside your record visibility.');
}
