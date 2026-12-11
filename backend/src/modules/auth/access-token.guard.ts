import { PATH_METADATA } from '@nestjs/common/constants';
import { isCustom, requireAction, routePermission } from './access-policy';
import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';
import { AuthService } from './auth.service';
import { AccessClaims } from './auth.types';

@Injectable()
export class AccessTokenGuard implements CanActivate {
  constructor(private readonly jwt: JwtService, private readonly auth: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const [scheme, token] = (request.headers.authorization ?? '').split(' ');
    if (scheme !== 'Bearer' || !token) throw new UnauthorizedException('Bearer access token required.');
    let claims: AccessClaims;
    try {
      claims = await this.jwt.verifyAsync<AccessClaims>(token);
    } catch {
      throw new UnauthorizedException('Access token is invalid or expired.');
    }
    request.authUser = await this.auth.authenticate(claims);
    const permission = routePermission(Reflect.getMetadata(PATH_METADATA, context.getClass()) ?? '', Reflect.getMetadata(PATH_METADATA, context.getHandler()) ?? '', request.method);
    if (permission && isCustom(request.authUser)) {
      requireAction(request.authUser, ...permission);
      // Assignment fields cannot bypass the dedicated Assign action.
      if (request.method !== 'GET' && request.body && ['ownerId', 'assigneeIds', 'userId', 'memberId'].some(key => request.body[key] !== undefined)) requireAction(request.authUser, permission[0], 'assign');
    }
    return true;
  }
}
