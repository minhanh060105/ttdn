import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
  ForbiddenException,
  SetMetadata,
  createParamDecorator,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

export const ROLES_KEY = 'roles';
export const Roles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles);

export interface AuthUserPayload {
  sub: number;
  role: string;
  handle?: string;
  email?: string;
  jti?: string;
  typ?: 'access' | 'refresh';
  iss?: string;
  aud?: string;
  iat?: number;
  exp?: number;
}

export interface AuthenticatedActor {
  id: number;
  role: string;
  handle?: string;
  email?: string;
  jti?: string;
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedActor | null => {
    const req = ctx.switchToHttp().getRequest();
    return req?.user ?? null;
  },
);

export const JWT_ISSUER = process.env.JWT_ISSUER || 'substack-api';
export const JWT_AUDIENCE = process.env.JWT_AUDIENCE || 'substack-client';

export function isProductionEnv(): boolean {
  return String(process.env.NODE_ENV || '').toLowerCase() === 'production';
}

export function getJwtSecret(): string {
  const secret = (process.env.JWT_SECRET || '').trim();
  if (secret.length >= 32) return secret;

  if (isProductionEnv()) {
    throw new Error(
      'JWT_SECRET bắt buộc phải có ít nhất 32 ký tự khi chạy NODE_ENV=production.',
    );
  }
  return secret || 'dev-only-jwt-secret-change-before-production-32ch';
}

export function extractBearerToken(req: any): string | null {
  const authHeader = String(req?.headers?.authorization || '').trim();
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

export function extractLegacyActorFromRequest(
  req: any,
): AuthenticatedActor | null {
  const allowLegacy =
    !isProductionEnv() &&
    String(process.env.ALLOW_LEGACY_USER_HEADER || 'false').toLowerCase() ===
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

export function verifyAccessPayload(
  jwtService: JwtService,
  token: string,
): AuthenticatedActor | null {
  try {
    const payload = jwtService.verify<AuthUserPayload>(token, {
      secret: getJwtSecret(),
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    });
    const subNum = Number(payload?.sub);
    if (!Number.isSafeInteger(subNum) || subNum <= 0) return null;
    if (payload?.typ && payload.typ !== 'access') return null;

    return {
      id: subNum,
      role: String(payload.role || 'user').toLowerCase(),
      handle: payload.handle,
      email: payload.email,
      jti: payload.jti,
    };
  } catch {
    return null;
  }
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwtService: JwtService) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const token = extractBearerToken(req);

    if (token) {
      const actor = verifyAccessPayload(this.jwtService, token);
      if (!actor) {
        throw new UnauthorizedException('Token không hợp lệ hoặc đã hết hạn.');
      }
      req.user = actor;
      return true;
    }

    const legacyActor = extractLegacyActorFromRequest(req);
    if (legacyActor) {
      req.user = legacyActor;
      return true;
    }

    throw new UnauthorizedException('Thiếu Bearer token.');
  }
}

@Injectable()
export class OptionalJwtAuthGuard implements CanActivate {
  constructor(private readonly jwtService: JwtService) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const token = extractBearerToken(req);

    if (!token) {
      req.user = extractLegacyActorFromRequest(req);
      return true;
    }

    const actor = verifyAccessPayload(this.jwtService, token);
    // Token hết hạn/không hợp lệ ở guard tùy chọn -> bỏ qua, không chặn 401
    req.user = actor || extractLegacyActorFromRequest(req) || null;
    return true;
  }
}

@Injectable()
export class RolesGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const handler = context.getHandler();
    const cls = context.getClass();
    const requiredRoles: string[] =
      Reflect.getMetadata(ROLES_KEY, handler) ||
      Reflect.getMetadata(ROLES_KEY, cls) ||
      [];

    if (!requiredRoles.length) return true;

    const req = context.switchToHttp().getRequest();
    const role = String(req?.user?.role || '').toLowerCase();
    if (!role) {
      throw new UnauthorizedException('Chưa xác thực người dùng.');
    }

    const normalized = requiredRoles.map((r) => r.toLowerCase());
    if (!normalized.includes(role)) {
      throw new ForbiddenException('Bạn không có quyền thực hiện thao tác này.');
    }

    return true;
  }
}
