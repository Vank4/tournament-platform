import { Body, Controller, Get, Inject, Patch, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { LocalAuthService, fields, type SessionTelemetry } from '../infrastructure/local-auth-service.js';

function parseDeviceName(ua: string | undefined, explicitDevice: string | undefined): string {
  if (explicitDevice && explicitDevice.trim()) return explicitDevice.trim().slice(0, 120);
  if (!ua) return 'Unknown Client';
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /Chrome\//.test(ua)
      ? 'Chrome'
      : /Firefox\//.test(ua)
        ? 'Firefox'
        : /Safari\//.test(ua)
          ? 'Safari'
          : /Dart\//i.test(ua)
            ? 'TVP Mobile App'
            : 'Client';
  const os = /iPhone|iPad|iOS/i.test(ua)
    ? 'iOS'
    : /Android/i.test(ua)
      ? 'Android'
      : /Windows/i.test(ua)
        ? 'Windows'
        : /Mac OS X/i.test(ua)
          ? 'macOS'
          : /Linux/i.test(ua)
            ? 'Linux'
            : 'OS';
  return `${browser} • ${os}`;
}

function extractSessionTelemetry(req: Request): SessionTelemetry {
  const xff = req.headers['x-forwarded-for'];
  const rawIp =
    (typeof xff === 'string' ? xff.split(',')[0]?.trim() : Array.isArray(xff) ? xff[0]?.trim() : undefined) ||
    req.ip ||
    req.socket.remoteAddress ||
    'unknown';
  const ipAddress = rawIp.replace(/^::ffff:/, '').slice(0, 64);
  const userAgent = typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'].slice(0, 256) : undefined;
  const explicitDevice = typeof req.headers['x-device-name'] === 'string' ? req.headers['x-device-name'] : undefined;
  return {
    ipAddress,
    deviceName: parseDeviceName(userAgent, explicitDevice),
    userAgent,
  };
}

@Controller()
export class LocalAuthController {
  constructor(@Inject(LocalAuthService) private readonly auth: LocalAuthService) {}

  private async run(request: Request, response: Response, action: string, work: () => Promise<unknown>, status = 200) {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('Pragma', 'no-cache');
    await this.auth.limit(action, request.ip ?? request.socket.remoteAddress ?? 'unknown');
    const data = await work();
    response.status(status).json({ success: true, data,
      meta: { request_id: response.locals.requestId, correlation_id: response.locals.correlationId } });
  }

  @Post('auth/register')
  register(@Body() body: unknown, @Req() req: Request, @Res() res: Response) {
    return this.run(req, res, 'register', async () => {
      const v = fields(body, { email: [3,254], username: [3,32], password: [12,128] });
      return this.auth.register(v.email!, v.username!, v.password!, res.locals.correlationId);
    }, 201);
  }
  @Post('auth/verify-email')
  verify(@Body() body: unknown, @Req() req: Request, @Res() res: Response) {
    return this.run(req, res, 'verify', async () => {
      return this.auth.verify(fields(body, { token: [64,64] }).token!, res.locals.correlationId);
    });
  }
  @Post('auth/resend-verification')
  resend(@Body() body: unknown, @Req() req: Request, @Res() res: Response) {
    return this.run(req, res, 'resend', async () => {
      return this.auth.resend(fields(body, { email: [3,254] }).email!, res.locals.correlationId);
    }, 202);
  }
  @Post('auth/login')
  login(@Body() body: unknown, @Req() req: Request, @Res() res: Response) {
    return this.run(req, res, 'login', async () => {
      const v = fields(body, { email: [3,254], password: [1,128] });
      return this.auth.login(v.email!, v.password!, res.locals.correlationId, extractSessionTelemetry(req));
    });
  }
  @Post('auth/refresh')
  refresh(@Body() body: unknown, @Req() req: Request, @Res() res: Response) {
    return this.run(req, res, 'refresh', async () => {
      return this.auth.refresh(fields(body, { refresh_token: [64,64] }).refresh_token!, res.locals.correlationId, extractSessionTelemetry(req));
    });
  }
  @Get('users/me')
  me(@Req() req: Request, @Res() res: Response) {
    return this.run(req, res, 'me', () => this.auth.me(req.headers.authorization));
  }
  @Patch('users/me/profile')
  updateMyProfile(@Body() body: Record<string, unknown>, @Req() req: Request, @Res() res: Response) {
    return this.run(req, res, 'profile-update', () =>
      this.auth.updateMyProfile(req.headers.authorization, body, res.locals.correlationId),
    );
  }
  @Post('auth/logout')
  logout(@Req() req: Request, @Res() res: Response) {
    return this.run(req, res, 'logout', () => this.auth.logout(req.headers.authorization, false, res.locals.correlationId));
  }
  @Post('auth/logout-all')
  logoutAll(@Req() req: Request, @Res() res: Response) {
    return this.run(req, res, 'logout', () => this.auth.logout(req.headers.authorization, true, res.locals.correlationId));
  }
}
