import {
  Injectable,
  BadRequestException,
  NotFoundException,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'crypto';
import { User } from '../entities/user.entity';
import { Role } from '../entities/role.entity';
import { RefreshToken } from '../entities/refresh-token.entity';
import { MailService } from './mail.service';
import {
  type AuthUserPayload,
  getJwtSecret,
  JWT_ISSUER,
  JWT_AUDIENCE,
} from './jwt-auth.guard';

interface RegisterPayload {
  email: string;
  password: string;
  preferred_language?: string;
  handle?: string;
}

interface CompleteProfilePayload {
  email: string;
  display_name?: string;
  handle?: string;
  bio?: string;
  avatar_url?: string | null;
  preferred_language?: string;
}

interface PendingRegistrationMemory {
  email: string;
  handle: string | null;
  password_hash: string;
  preferred_language: string;
  otp_hash: string;
  expires_at: number;
  attempts: number;
}

@Injectable()
export class AuthService {
  private readonly pendingStore = new Map<string, PendingRegistrationMemory>();

  private readonly OTP_TTL_MS = 10 * 60 * 1000;
  private readonly MAX_OTP_ATTEMPTS = 5;
  private readonly ACCESS_TTL_SEC = 60 * 15;
  private readonly REFRESH_TTL_SEC = 60 * 60 * 24 * 7;

  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Role)
    private readonly roleRepo: Repository<Role>,
    @InjectRepository(RefreshToken)
    private readonly refreshRepo: Repository<RefreshToken>,
    private readonly mailService: MailService,
    private readonly jwtService: JwtService,
  ) {}

  private generateOtp(): string {
    return String(crypto.randomInt(100000, 1000000));
  }

  private hashHex(val: string): string {
    return crypto.createHash('sha256').update(val).digest('hex');
  }

  private timingSafeHexEqual(aHex: string, bHex: string): boolean {
    if (!aHex || !bHex || aHex.length !== bHex.length) return false;
    const aBuf = Buffer.from(aHex, 'hex');
    const bBuf = Buffer.from(bHex, 'hex');
    if (aBuf.length !== bBuf.length || aBuf.length === 0) return false;
    return crypto.timingSafeEqual(aBuf, bBuf);
  }

  private cleanupExpiredPending() {
    const now = Date.now();
    for (const [key, item] of this.pendingStore.entries()) {
      if (now > item.expires_at) this.pendingStore.delete(key);
    }
  }

  private sanitizeHandle(raw: string): string {
    return raw
      .replace(/^@/, '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 30);
  }

  private async generateUniqueHandle(
    rawHandle: string | undefined,
    email: string,
    excludeUserId?: string,
  ): Promise<string> {
    const explicit = rawHandle ? this.sanitizeHandle(rawHandle) : '';
    if (rawHandle && explicit.length < 2) {
      throw new BadRequestException(
        'Handle phải có ít nhất 2 ký tự (chữ, số, dấu gạch dưới).',
      );
    }

    const emailPrefix =
      this.sanitizeHandle(email.split('@')[0] || 'user') || 'user';
    const candidates = explicit
      ? [explicit]
      : [
          emailPrefix,
          ...Array.from({ length: 6 }, () =>
            `${emailPrefix.slice(0, 20)}_${Date.now().toString().slice(-4)}${Math.floor(10 + Math.random() * 89)}`.slice(
              0,
              30,
            ),
          ),
        ];

    for (const candidate of candidates) {
      if (candidate.length < 2) continue;

      const qb = this.userRepo
        .createQueryBuilder('u')
        .where('LOWER(u.handle) = :handle', { handle: candidate });

      if (excludeUserId) {
        qb.andWhere('u.id != :excludeId', { excludeId: excludeUserId });
      }

      const existed = await qb.getOne();
      if (!existed) return candidate;
    }

    throw new BadRequestException('Handle đã có người sử dụng.');
  }

  private async resolveDefaultUserRole(): Promise<Role> {
    const existing =
      (await this.roleRepo.findOne({ where: { code: 'user' } })) ||
      (await this.roleRepo.findOne({ where: { code: 'reader' } }));
    if (existing) return existing;

    const created = this.roleRepo.create({
      code: 'user',
      name: 'Độc giả',
      description: 'Tài khoản người dùng mặc định',
    });

    return this.roleRepo.save(created);
  }

  private async resolveRoleName(user: User): Promise<string> {
    const roleId = Number(user.role_id);
    if (roleId === 1) return 'admin';
    if (roleId === 2) return 'blogger';

    if (user.role_id != null) {
      const role = await this.roleRepo
        .findOne({ where: { id: user.role_id } })
        .catch(() => null);
      const code = String(role?.code || '').toLowerCase();
      if (code === 'admin' || code === 'blogger') return code;
    }
    return 'user';
  }

  private formatUser(user: User, roleName = 'user') {
    return {
      id: user.id,
      role_id: user.role_id,
      role: roleName,
      handle: user.handle,
      email: user.email,
      display_name: user.display_name,
      bio: user.bio,
      avatar_url: user.avatar_url ?? null,
      preferred_language: user.preferred_language ?? 'vi',
      email_verified: true,
    };
  }

  private async issueTokenPair(user: User, roleName: string) {
    const secret = getJwtSecret();
    const userId = Number(user.id);
    const accessJti = crypto.randomUUID();
    const refreshJti = crypto.randomUUID();

    const token = this.jwtService.sign(
      {
        sub: userId,
        role: roleName,
        handle: user.handle,
        email: user.email,
        jti: accessJti,
        typ: 'access',
      },
      {
        secret,
        expiresIn: this.ACCESS_TTL_SEC,
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
      },
    );

    const refreshToken = this.jwtService.sign(
      {
        sub: userId,
        role: roleName,
        jti: refreshJti,
        typ: 'refresh',
      },
      {
        secret,
        expiresIn: this.REFRESH_TTL_SEC,
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
      },
    );

    const entity = this.refreshRepo.create({
      jti: refreshJti,
      user_id: String(userId),
      token_hash: this.hashHex(refreshToken),
      expires_at: new Date(Date.now() + this.REFRESH_TTL_SEC * 1000),
      revoked_at: null,
    });
    await this.refreshRepo.save(entity);

    return { token, refreshToken, expiresIn: this.ACCESS_TTL_SEC };
  }

  private async buildAuthResponse(
    user: User,
    message: string,
    extra: Record<string, any> = {},
  ) {
    const roleName = await this.resolveRoleName(user);
    const pair = await this.issueTokenPair(user, roleName);

    return {
      success: true,
      ...extra,
      message,
      token: pair.token,
      refreshToken: pair.refreshToken,
      expires_in: pair.expiresIn,
      user: this.formatUser(user, roleName),
    };
  }

  private verifyRefreshPayload(raw: string): AuthUserPayload | null {
    try {
      const payload = this.jwtService.verify<AuthUserPayload>(raw, {
        secret: getJwtSecret(),
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
      });
      if (!payload?.jti || payload?.typ !== 'refresh') return null;
      return payload;
    } catch {
      return null;
    }
  }

  async getCurrentUserProfile(userId: number) {
    const user = await this.userRepo.findOne({
      where: { id: String(userId) } as any,
    });
    if (!user) throw new UnauthorizedException('Tài khoản không tồn tại.');
    if (user.banned_at) {
      throw new ForbiddenException(
        user.ban_reason
          ? `Tài khoản đã bị khóa: ${user.ban_reason}`
          : 'Tài khoản đã bị khóa.',
      );
    }
    const roleName = await this.resolveRoleName(user);
    return this.formatUser(user, roleName);
  }

  async refreshSession(refreshTokenRaw?: string) {
    const raw = String(refreshTokenRaw || '').trim();
    if (!raw) {
      throw new UnauthorizedException('Thiếu refresh token.');
    }

    const payload = this.verifyRefreshPayload(raw);
    if (!payload?.jti) {
      throw new UnauthorizedException('Refresh token không hợp lệ.');
    }

    const record = await this.refreshRepo.findOne({
      where: { jti: payload.jti },
    });

    if (!record) {
      throw new UnauthorizedException('Refresh token không tồn tại.');
    }

    const now = new Date();
    if (record.revoked_at !== null) {
      // Phát hiện tái sử dụng token đã thu hồi -> thu hồi toàn bộ phiên của user
      await this.refreshRepo.update(
        { user_id: record.user_id, revoked_at: IsNull() },
        { revoked_at: now },
      );
      throw new UnauthorizedException(
        'Refresh token đã bị thu hồi. Vui lòng đăng nhập lại.',
      );
    }

    if (record.expires_at.getTime() <= now.getTime()) {
      await this.refreshRepo.update({ id: record.id }, { revoked_at: now });
      throw new UnauthorizedException('Refresh token đã hết hạn.');
    }

    if (!this.timingSafeHexEqual(record.token_hash, this.hashHex(raw))) {
      await this.refreshRepo.update(
        { user_id: record.user_id, revoked_at: IsNull() },
        { revoked_at: now },
      );
      throw new UnauthorizedException('Refresh token không khớp.');
    }

    await this.refreshRepo.update({ id: record.id }, { revoked_at: now });

    const user = await this.userRepo.findOne({
      where: { id: String(payload.sub) } as any,
    });
    if (!user || user.banned_at) {
      throw new UnauthorizedException('Tài khoản không khả dụng.');
    }

    return this.buildAuthResponse(user, 'Làm mới phiên thành công.');
  }

  async revokeRefreshToken(refreshTokenRaw?: string) {
    const raw = String(refreshTokenRaw || '').trim();
    if (!raw) return;
    const payload = this.verifyRefreshPayload(raw);
    if (!payload?.jti) return;

    await this.refreshRepo.update(
      { jti: payload.jti, revoked_at: IsNull() },
      { revoked_at: new Date() },
    );
  }

  async register(dto: RegisterPayload) {
    this.cleanupExpiredPending();

    const email = (dto.email || '').trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new BadRequestException('Địa chỉ email không hợp lệ.');
    }

    const password = String(dto.password ?? '');
    if (password.length < 8) {
      throw new BadRequestException('Mật khẩu phải có ít nhất 8 ký tự.');
    }

    const existedUser = await this.userRepo
      .createQueryBuilder('u')
      .where('LOWER(u.email) = :email', { email })
      .getOne();

    if (existedUser) {
      if (existedUser.banned_at) {
        throw new ForbiddenException('Tài khoản này đã bị khóa.');
      }
      throw new BadRequestException(
        'Email này đã được đăng ký. Vui lòng đăng nhập.',
      );
    }

    const handle = dto.handle
      ? await this.generateUniqueHandle(dto.handle, email)
      : null;
    const password_hash = await bcrypt.hash(password, 12);
    const otp = this.generateOtp();

    this.pendingStore.set(email, {
      email,
      handle,
      password_hash,
      preferred_language: dto.preferred_language || 'vi',
      otp_hash: this.hashHex(otp),
      expires_at: Date.now() + this.OTP_TTL_MS,
      attempts: 0,
    });

    const mailResult = await this.mailService.sendOtpEmail(email, otp);

    return {
      success: true,
      pending_verification: true,
      next_step: 'verify-email',
      otp_sent: mailResult.sent,
      message: mailResult.sent
        ? 'Mã OTP đã được gửi tới email. Vui lòng xác thực để kích hoạt tài khoản.'
        : 'Đã tạo yêu cầu đăng ký tạm. Chưa gửi được SMTP.',
    };
  }

  async verifyEmail(dto: { email?: string; otp?: string; code?: string }) {
    this.cleanupExpiredPending();

    const email = (dto.email || '').trim().toLowerCase();
    const otp = String(dto.otp ?? dto.code ?? '').trim();

    if (!email) throw new BadRequestException('Thiếu địa chỉ email cần xác thực.');
    if (!/^\d{6}$/.test(otp))
      throw new BadRequestException('Mã OTP phải gồm 6 chữ số.');

    const existingUser = await this.userRepo
      .createQueryBuilder('u')
      .where('LOWER(u.email) = :email', { email })
      .getOne();

    if (existingUser) {
      if (existingUser.banned_at) {
        throw new ForbiddenException('Tài khoản này đã bị khóa.');
      }
      return this.buildAuthResponse(
        existingUser,
        'Tài khoản đã được xác thực.',
        { next_step: 'profile' },
      );
    }

    const pending = this.pendingStore.get(email);
    if (!pending) {
      throw new NotFoundException(
        'Không tìm thấy yêu cầu đăng ký chờ xác thực. Vui lòng đăng ký lại.',
      );
    }

    if (Date.now() > pending.expires_at) {
      this.pendingStore.delete(email);
      throw new BadRequestException('Mã OTP đã hết hạn. Vui lòng đăng ký lại.');
    }

    if (pending.attempts >= this.MAX_OTP_ATTEMPTS) {
      this.pendingStore.delete(email);
      throw new BadRequestException(
        'Bạn đã nhập sai OTP quá số lần cho phép. Vui lòng đăng ký lại.',
      );
    }

    if (!this.timingSafeHexEqual(pending.otp_hash, this.hashHex(otp))) {
      pending.attempts += 1;
      throw new BadRequestException('Mã OTP không chính xác.');
    }

    const handle = await this.generateUniqueHandle(
      pending.handle || undefined,
      email,
    );
    const displayName = email.split('@')[0] || 'user';
    const role = await this.resolveDefaultUserRole();

    const saved = await this.userRepo.save(
      this.userRepo.create({
        role_id: role.id,
        handle,
        email,
        password_hash: pending.password_hash,
        display_name: displayName,
        bio: null,
        avatar_url: null,
        preferred_language: pending.preferred_language || 'vi',
        banned_at: null,
        ban_reason: null,
      }),
    );

    this.pendingStore.delete(email);

    return this.buildAuthResponse(
      saved,
      'Xác thực email thành công. Tài khoản đã được kích hoạt.',
      { next_step: 'profile' },
    );
  }

  async resendOtp(dto: { email?: string }) {
    this.cleanupExpiredPending();

    const email = (dto.email || '').trim().toLowerCase();
    if (!email) throw new BadRequestException('Thiếu địa chỉ email.');

    const pending = this.pendingStore.get(email);
    if (!pending) {
      throw new NotFoundException(
        'Không tìm thấy yêu cầu đăng ký chờ xác thực cho email này.',
      );
    }

    const otp = this.generateOtp();
    pending.otp_hash = this.hashHex(otp);
    pending.expires_at = Date.now() + this.OTP_TTL_MS;
    pending.attempts = 0;

    const mailResult = await this.mailService.sendOtpEmail(email, otp);

    return {
      success: true,
      otp_sent: mailResult.sent,
      message: mailResult.sent
        ? 'Mã xác nhận mới đã được gửi vào email của bạn!'
        : 'Đã tạo mã OTP mới (chưa gửi được SMTP).',
    };
  }

  async completeOnboarding(dto: CompleteProfilePayload) {
    const email = (dto.email || '').trim().toLowerCase();
    if (!email)
      throw new BadRequestException(
        'Thiếu địa chỉ email để hoàn thiện hồ sơ.',
      );

    const user = await this.userRepo
      .createQueryBuilder('u')
      .where('LOWER(u.email) = :email', { email })
      .getOne();

    if (!user) {
      throw new BadRequestException(
        'Tài khoản chưa được xác thực OTP nên chưa tồn tại.',
      );
    }

    if (user.banned_at) {
      throw new ForbiddenException('Tài khoản này đã bị khóa.');
    }

    if (dto.handle !== undefined && dto.handle.trim() !== '') {
      user.handle = await this.generateUniqueHandle(dto.handle, email, user.id);
    }
    if (dto.display_name !== undefined) {
      const cleanName = dto.display_name.trim();
      if (!cleanName)
        throw new BadRequestException('Tên hiển thị không được để trống.');
      user.display_name = cleanName;
    }
    if (dto.bio !== undefined) user.bio = dto.bio?.trim() || null;
    if (dto.avatar_url !== undefined) user.avatar_url = dto.avatar_url || null;
    if (dto.preferred_language)
      user.preferred_language = dto.preferred_language;

    const updated = await this.userRepo.save(user);

    return this.buildAuthResponse(updated, 'Hoàn tất thiết lập hồ sơ thành công.');
  }

  async login(dto: { email: string; password?: string }) {
    const email = (dto.email || '').trim().toLowerCase();
    const password = dto.password || '';

    if (!email || !password) {
      throw new BadRequestException('Vui lòng nhập đầy đủ email và mật khẩu.');
    }

    const user = await this.userRepo
      .createQueryBuilder('u')
      .where('LOWER(u.email) = :email', { email })
      .getOne();

    if (!user || !user.password_hash) {
      throw new UnauthorizedException('Email hoặc mật khẩu không chính xác.');
    }

    if (user.banned_at) {
      throw new ForbiddenException(
        user.ban_reason
          ? `Tài khoản đã bị khóa: ${user.ban_reason}`
          : 'Tài khoản đã bị khóa.',
      );
    }

    const matched = await bcrypt.compare(password, user.password_hash);
    if (!matched) {
      throw new UnauthorizedException('Email hoặc mật khẩu không chính xác.');
    }

    return this.buildAuthResponse(user, 'Đăng nhập thành công.');
  }
}
