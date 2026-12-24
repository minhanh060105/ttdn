import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { AuthService } from './auth.service';
import {
  CurrentUser,
  JwtAuthGuard,
  type AuthenticatedActor,
} from './jwt-auth.guard';

interface RegisterPayload {
  email: string;
  password: string;
  preferred_language?: string;
  handle?: string;
}

interface VerifyEmailPayload {
  email: string;
  otp?: string;
  code?: string;
}

interface CompleteProfilePayload {
  email: string;
  display_name?: string;
  handle?: string;
  bio?: string;
  avatar_url?: string | null;
  preferred_language?: string;
}

function parseCookies(req: any): Record<string, string> {
  const header = String(req?.headers?.cookie || '');
  const out: Record<string, string> = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    out[k] = decodeURIComponent(v);
  }
  return out;
}

function isHttpsRequest(req?: any): boolean {
  if (String(process.env.NODE_ENV || '').toLowerCase() === 'production') {
    return true;
  }
  const proto = String(req?.headers?.['x-forwarded-proto'] || '').toLowerCase();
  const cfVisitor = String(req?.headers?.['cf-visitor'] || '').toLowerCase();
  return proto.includes('https') || cfVisitor.includes('"scheme":"https"');
}

function buildCookieParts(
  value: string,
  maxAgeSec: number,
  secure: boolean,
): string {
  const domain = String(process.env.COOKIE_DOMAIN || '').trim();
  const parts = [
    `refresh_token=${value}`,
    'HttpOnly',
    'Path=/api/auth',
    `Max-Age=${maxAgeSec}`,
    secure ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (domain) parts.push(`Domain=${domain}`);
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

function setRefreshCookie(res: any, refreshToken: string, req?: any) {
  const secure = isHttpsRequest(req);
  const maxAge = Number(process.env.REFRESH_COOKIE_MAX_AGE || 604800);
  res.setHeader(
    'Set-Cookie',
    buildCookieParts(encodeURIComponent(refreshToken), maxAge, secure),
  );
}

function clearRefreshCookie(res: any, req?: any) {
  const secure = isHttpsRequest(req);
  res.setHeader('Set-Cookie', buildCookieParts('', 0, secure));
}

@Controller('api/auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  register(@Body() body: RegisterPayload) {
    return this.authService.register(body);
  }

  @Post('verify-email')
  @HttpCode(HttpStatus.OK)
  async verifyEmail(
    @Body() body: VerifyEmailPayload,
    @Req() req: any,
    @Res({ passthrough: true }) res: any,
  ) {
    const data = await this.authService.verifyEmail(body);
    if (data.refreshToken) setRefreshCookie(res, data.refreshToken, req);
    return data;
  }

  @Post('resend-otp')
  @HttpCode(HttpStatus.OK)
  resendOtp(@Body() body: { email?: string }) {
    return this.authService.resendOtp(body);
  }

  @Post('onboarding')
  @HttpCode(HttpStatus.OK)
  async onboarding(
    @Body() body: CompleteProfilePayload,
    @Req() req: any,
    @Res({ passthrough: true }) res: any,
  ) {
    const data = await this.authService.completeOnboarding(body);
    if (data.refreshToken) setRefreshCookie(res, data.refreshToken, req);
    return data;
  }

  @Post('complete-profile')
  @HttpCode(HttpStatus.OK)
  async completeProfile(
    @Body() body: CompleteProfilePayload,
    @Req() req: any,
    @Res({ passthrough: true }) res: any,
  ) {
    const data = await this.authService.completeOnboarding(body);
    if (data.refreshToken) setRefreshCookie(res, data.refreshToken, req);
    return data;
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(
    @Body() body: { email: string; password?: string },
    @Req() req: any,
    @Res({ passthrough: true }) res: any,
  ) {
    const data = await this.authService.login(body);
    if (data.refreshToken) setRefreshCookie(res, data.refreshToken, req);
    return data;
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(
    @Body() body: { refreshToken?: string },
    @Req() req: any,
    @Res({ passthrough: true }) res: any,
  ) {
    const cookies = parseCookies(req);
    const token = body?.refreshToken || cookies.refresh_token;
    const data = await this.authService.refreshSession(token);
    if (data.refreshToken) setRefreshCookie(res, data.refreshToken, req);
    return data;
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout(
    @Body() body: { refreshToken?: string },
    @Req() req: any,
    @Res({ passthrough: true }) res: any,
  ) {
    const cookies = parseCookies(req);
    await this.authService.revokeRefreshToken(
      body?.refreshToken || cookies.refresh_token,
    );
    clearRefreshCookie(res, req);
    return { success: true, message: 'Đã đăng xuất.' };
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  async me(@CurrentUser() user: AuthenticatedActor) {
    const profile = await this.authService.getCurrentUserProfile(user.id);
    return { success: true, data: profile };
  }
}
