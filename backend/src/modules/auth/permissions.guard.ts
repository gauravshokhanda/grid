import { isCustom, can } from './access-policy';
import { CanActivate, ExecutionContext, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthenticatedUser } from './auth.types';

const PERMISSION_REQUIREMENT = 'grid.permission.requirement';
export const RequirePermission = (pageKey: string, minimumLevel = 1) => SetMetadata(PERMISSION_REQUIREMENT, { pageKey, minimumLevel });

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<{ pageKey: string; minimumLevel: number }>(PERMISSION_REQUIREMENT, [context.getHandler(), context.getClass()]);
    if (!required) return true;
    const user = context.switchToHttp().getRequest<{ authUser?: AuthenticatedUser }>().authUser;
    if (!user) return false;
    if (user.role.key === 'ADMIN') return true;
    if (isCustom(user)) return can(user, required.pageKey);
    return user.permissions.some((permission) => permission.pageKey === required.pageKey && permission.accessLevel >= required.minimumLevel);
  }
}
