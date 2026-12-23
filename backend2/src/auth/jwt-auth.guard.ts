import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import * as crypto from 'crypto';

export interface AuthUserPayload {
  sub: number;
  role: string;
  handle?: string;
  email?: string;
  iat?: number;
  exp?: number;
}

export interface AuthenticatedActor {
  id: number;
  role: string;
  handle?: string;
  email?: string;
}

function base64UrlDecode(input: string): string {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64').toString('utf8');
}

function base64UrlEncode(buf: Buffer | string): string {
  return Buffer.from(buf)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

export function getJwtSecret(): string {
  return process.env.JWT_SECRET || 'dev-only-change-jwt-secret-in-env';
}

export function signJwt(
  payload: Omit<AuthUserPayload, 'iat' | 'exp'>,
  secret = getJwtSecret(),
  expiresInSec = 60 * 60 * 24 * 7,
): string {
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const now = Math.floor(Date.now() / 1000);
  const body = base64UrlEncode(
    JSON.stringify({ ...payload, iat: now, exp: now + expiresInSec }),
  );
  const data = `${header}.${body}`;
  const sig = crypto
    .createHmac('sha256', secret)
    .update(data)
    .digest();
  return `${data}.${base64UrlEncode(sig)}`;
}

export function verifyJwt(
  token: string,
  secret = getJwtSecret(),
): AuthUserPayload | null {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) return null;
  const [header, body, sig] = parts;
  const data = `${header}.${body}`;
  const expected = base64UrlEncode(
    crypto.createHmac('sha256', secret).update(data).digest(),
  );

  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const payload = JSON.parse(base64UrlDecode(body)) as AuthUserPayload;
    const now = Math.floor(Date.now() / 1000);
    if (!payload?.sub || (payload.exp && payload.exp < now)) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export function extractActorFromRequest(req: any): AuthenticatedActor | null {
  const authHeader = String(req?.headers?.authorization || '');
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (match) {
    const payload = verifyJwt(match[1].trim(), getJwtSecret());
    if (!payload) return null;
    return {
      id: Number(payload.sub),
      role: String(payload.role || 'user').toLowerCase(),
      handle: payload.handle,
      email: payload.email,
    };
  }

  const allowLegacy =
    String(process.env.ALLOW_LEGACY_USER_HEADER || 'true').toLowerCase() ===
    'true';
  const legacyId = Number(req?.headers?.['x-user-id'] || 0);
  if (allowLegacy && Number.isSafeInteger(legacyId) && legacyId > 0) {
    return {
      id: legacyId,
      role: String(req?.headers?.['x-user-role'] || 'user').toLowerCase(),
    };
  }

  return null;
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  private readonly secret = getJwtSecret();

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const authHeader = String(req.headers?.authorization || '');
    const match = authHeader.match(/^Bearer\s+(.+)$/i);

    if (match) {
      const payload = verifyJwt(match[1].trim(), this.secret);
      if (!payload) {
        throw new UnauthorizedException('Token không hợp lệ hoặc đã hết hạn.');
      }
      req.user = {
        id: Number(payload.sub),
        role: String(payload.role || 'user').toLowerCase(),
        handle: payload.handle,
        email: payload.email,
      };
      return true;
    }

    // Tạm thời cho phép fallback header khi đang migrate các trang cũ
    const actor = extractActorFromRequest(req);
    if (actor) {
      req.user = actor;
      return true;
    }

    throw new UnauthorizedException('Thiếu Bearer token.');
  }
}
