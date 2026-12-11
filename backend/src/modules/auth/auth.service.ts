import {
  Injectable,
  ForbiddenException,
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomBytes } from 'node:crypto';
import { compare } from 'bcryptjs';
import { ConfigService } from '@nestjs/config';
import { Prisma, UserStatus } from '@prisma/client';
import { PrismaService } from '../prisma.service';
import { AccessClaims, AuthenticatedUser } from './auth.types';
import { durationMs } from './auth.utils';
import { requireAction } from './access-policy';
import { ownerIds } from './record-policy';

const roleInclude = {
  role: { include: { grants: true, permissions: { include: { permission: true } } } },
} satisfies Prisma.UserInclude;

const safeUser = (user: Prisma.UserGetPayload<{ include: typeof roleInclude }>, sessionId: string): AuthenticatedUser => ({
  id: user.id,
  email: user.email,
  phone: user.phone,
  displayName: user.displayName,
  role: { key: user.role.key, name: user.role.name },
  permissions: user.role.permissions.map(({ permission, accessLevel }) => ({ pageKey: permission.pageKey, accessLevel })),
  grants: user.role.grants.map(g => ({ moduleKey: g.moduleKey, actions: g.actions as string[], scope: g.scope as 'OWN' | 'TEAM' | 'ALL' })),
  sessionId,
});
const publicUser = (user: AuthenticatedUser) => ({
  id: user.id,
  email: user.email,
  phone: user.phone,
  displayName: user.displayName,
  role: user.role,
  permissions: user.permissions, grants: user.grants,
});

const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex');
const newRefreshToken = () => randomBytes(48).toString('base64url');

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  async assignmentOptions(actor: AuthenticatedUser, module: string) {
    if (!['TASKS', 'INDUSTRIAL_LEADS', 'RETAIL_LEADS', 'TEAAS_LEADS'].includes(module)) throw new ForbiddenException('Assignment module is not permitted.');
    requireAction(actor, module, 'assign');
    const ids = await ownerIds(this.prisma, actor, module);
    return { data: await this.prisma.user.findMany({
      where: { status: UserStatus.ACTIVE, role: { active: true }, ...(ids ? { id: { in: ids } } : {}) },
      select: { id: true, displayName: true }, orderBy: { displayName: 'asc' },
    }) };
  }

  async login(email: string, password: string, metadata: { userAgent?: string; ipAddress?: string }) {
    const user = await this.prisma.user.findUnique({ where: { email: email.trim().toLowerCase() }, include: roleInclude });
    const valid = Boolean(user?.passwordHash && await compare(password, user.passwordHash));
    if (!user || !valid || user.status !== UserStatus.ACTIVE || !user.role.active) throw new UnauthorizedException('Invalid email or password.');

    const now = new Date();
    const expiresAt = new Date(now.getTime() + durationMs(this.config.get<string>('JWT_REFRESH_EXPIRES_IN'), 7 * 24 * 60 * 60 * 1000));
    const refreshToken = newRefreshToken();
    const session = await this.prisma.$transaction(async (tx) => {
      const created = await tx.userSession.create({
        data: { userId: user.id, userAgent: metadata.userAgent?.slice(0, 500), ipAddress: metadata.ipAddress?.slice(0, 45), expiresAt },
        select: { id: true },
      });
      await tx.refreshToken.create({ data: { sessionId: created.id, tokenHash: tokenHash(refreshToken), expiresAt } });
      return created;
    });
    return { accessToken: await this.createAccessToken(user.id, session.id), refreshToken, user: publicUser(safeUser(user, session.id)) };
  }

  async refresh(refreshToken: string) {
    const now = new Date();
    const hash = tokenHash(refreshToken);
    const current = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: hash },
      include: { session: { include: { user: { include: roleInclude } } } },
    });
    if (!current || current.revokedAt || current.expiresAt <= now || current.session.revokedAt || current.session.expiresAt <= now || current.session.user.status !== UserStatus.ACTIVE || !current.session.user.role.active) {
      throw new UnauthorizedException('Refresh token is invalid or expired.');
    }

    const replacement = newRefreshToken();
    const expiresAt = new Date(now.getTime() + durationMs(this.config.get<string>('JWT_REFRESH_EXPIRES_IN'), 7 * 24 * 60 * 60 * 1000));
    const rotated = await this.prisma.$transaction(async (tx) => {
      const claim = await tx.refreshToken.updateMany({ where: { id: current.id, revokedAt: null }, data: { revokedAt: now } });
      if (claim.count !== 1) throw new UnauthorizedException('Refresh token has already been used.');
      await tx.userSession.update({ where: { id: current.sessionId }, data: { expiresAt } });
      await tx.refreshToken.create({ data: { sessionId: current.sessionId, tokenHash: tokenHash(replacement), expiresAt } });
      return true;
    });
    if (!rotated) throw new UnauthorizedException('Refresh token rotation failed.');
    return {
      accessToken: await this.createAccessToken(current.session.userId, current.sessionId),
      refreshToken: replacement,
      user: publicUser(safeUser(current.session.user, current.sessionId)),
    };
  }

  async logout(refreshToken?: string, sessionId?: string) {
    const now = new Date();
    if (sessionId) {
      await this.prisma.$transaction([
        this.prisma.refreshToken.updateMany({ where: { sessionId, revokedAt: null }, data: { revokedAt: now } }),
        this.prisma.userSession.updateMany({ where: { id: sessionId, revokedAt: null }, data: { revokedAt: now } }),
      ]);
      return { success: true };
    }
    if (refreshToken) {
      const token = await this.prisma.refreshToken.findUnique({ where: { tokenHash: tokenHash(refreshToken) } });
      if (token) {
        await this.prisma.$transaction([
          this.prisma.refreshToken.updateMany({ where: { sessionId: token.sessionId, revokedAt: null }, data: { revokedAt: now } }),
          this.prisma.userSession.updateMany({ where: { id: token.sessionId, revokedAt: null }, data: { revokedAt: now } }),
        ]);
      }
    }
    return { success: true };
  }

  async authenticate(claims: AccessClaims): Promise<AuthenticatedUser> {
    if (!claims.sub || !claims.sid) throw new UnauthorizedException('Invalid access token.');
    const session = await this.prisma.userSession.findUnique({
      where: { id: claims.sid },
      include: { user: { include: roleInclude } },
    });
    const now = new Date();
    if (!session || session.userId !== claims.sub || session.revokedAt || session.expiresAt <= now || session.user.status !== UserStatus.ACTIVE || !session.user.role.active) {
      throw new UnauthorizedException('Session is expired or revoked.');
    }
    return safeUser(session.user, session.id);
  }

  async me(user: AuthenticatedUser) {
    return { id: user.id, email: user.email, phone: user.phone, displayName: user.displayName, role: user.role, permissions: user.permissions, grants: user.grants };
  }

  private async createAccessToken(userId: string, sessionId: string): Promise<string> {
    if (!this.config.get<string>('JWT_SECRET')) throw new InternalServerErrorException('JWT_SECRET is not configured.');
    const expiresIn = this.config.get<string>('JWT_EXPIRES_IN') || '15m';
    return this.jwt.signAsync({ sub: userId, sid: sessionId }, { expiresIn: expiresIn as `${number}${'s' | 'm' | 'h' | 'd'}` });
  }
}
