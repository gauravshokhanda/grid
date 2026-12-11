import { Body, Controller, Get, Headers, Ip, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ConfigService } from '@nestjs/config';
import { Request, Response } from 'express';
import { AccessTokenGuard } from './access-token.guard';
import { AuthService } from './auth.service';
import { LoginDto, LogoutDto, RefreshDto } from './auth.dto';
import { durationMs } from './auth.utils';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService, private readonly config: ConfigService) {}

  @Get('assignment-options')
  @UseGuards(AccessTokenGuard)
  assignmentOptions(@Req() req: Request, @Query('module') module: string) {
    return this.auth.assignmentOptions(req.authUser!, module);
  }

  private setWebRefreshCookie(response: Response, token: string) {
    response.cookie('grid_v2_refresh', token, {
      httpOnly: true,
      secure: this.config.get<string>('NODE_ENV') === 'production',
      sameSite: 'lax',
      path: '/api/v1/auth/web',
      maxAge: durationMs(this.config.get<string>('JWT_REFRESH_EXPIRES_IN'), 7 * 24 * 60 * 60 * 1000),
    });
  }

  private clearWebRefreshCookie(response: Response) {
    response.clearCookie('grid_v2_refresh', {
      httpOnly: true,
      secure: this.config.get<string>('NODE_ENV') === 'production',
      sameSite: 'lax',
      path: '/api/v1/auth/web',
    });
  }

  private webRefreshToken(request: Request) {
    const cookieHeader = request.headers.cookie ?? '';
    const value = cookieHeader.split(';').map((part) => part.trim()).find((part) => part.startsWith('grid_v2_refresh='))?.slice('grid_v2_refresh='.length);
    try { return value ? decodeURIComponent(value) : undefined; }
    catch { return undefined; }
  }

  @Post('login')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  login(@Body() dto: LoginDto, @Headers('user-agent') userAgent: string | undefined, @Ip() ipAddress: string) {
    return this.auth.login(dto.email, dto.password, { userAgent, ipAddress });
  }

  @Post('web/login')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async webLogin(@Body() dto: LoginDto, @Headers('user-agent') userAgent: string | undefined, @Ip() ipAddress: string, @Res({ passthrough: true }) response: Response) {
    const result = await this.auth.login(dto.email, dto.password, { userAgent, ipAddress });
    this.setWebRefreshCookie(response, result.refreshToken);
    return { accessToken: result.accessToken, user: result.user };
  }

  @Post('web/refresh')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async webRefresh(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    const token = this.webRefreshToken(request);
    try {
      if (!token) return this.auth.refresh('');
      const result = await this.auth.refresh(token);
      this.setWebRefreshCookie(response, result.refreshToken);
      return { accessToken: result.accessToken, user: result.user };
    } catch (error) {
      this.clearWebRefreshCookie(response);
      throw error;
    }
  }

  @Post('refresh')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  refresh(@Body() dto: RefreshDto) {
    return this.auth.refresh(dto.refreshToken);
  }

  @Post('logout')
  @UseGuards(AccessTokenGuard)
  logout(@Body() dto: LogoutDto, @Req() request: Request) {
    return this.auth.logout(dto.refreshToken, request.authUser?.sessionId);
  }

  @Post('web/logout')
  @UseGuards(AccessTokenGuard)
  async webLogout(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    await this.auth.logout(undefined, request.authUser?.sessionId);
    this.clearWebRefreshCookie(response);
    return { success: true };
  }

  @Get('me')
  @UseGuards(AccessTokenGuard)
  me(@Req() request: Request) {
    return this.auth.me(request.authUser!);
  }
}
