import {
  Injectable,
  BadRequestException,
  NotFoundException,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import { User } from '../entities/user.entity';
import { Role } from '../entities/role.entity';

interface RegisterPayload {
  email: string;
  password: string;
  preferred_language?: string;
}

interface CompleteProfilePayload {
  email: string;
  display_name?: string;
  handle?: string;
  bio?: string;
  avatar_url?: string | null;
  preferred_language?: string;
}

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Role)
    private readonly roleRepo: Repository<Role>,
  ) {}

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
      throw new BadRequestException('Handle phải có ít nhất 2 ký tự (chữ, số, dấu gạch dưới).');
    }

    const emailPrefix = this.sanitizeHandle(email.split('@')[0] || 'user') || 'user';
    const candidates = explicit
      ? [explicit]
      : [
          emailPrefix,
          ...Array.from({ length: 6 }, () =>
            `${emailPrefix.slice(0, 20)}_${Date.now().toString().slice(-4)}${Math.floor(10 + Math.random() * 89)}`.slice(0, 30),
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

  private formatUser(user: User) {
    const verifiedAt = (user as User & { email_verified_at?: Date | null }).email_verified_at ?? null;
    return {
      id: user.id,
      role_id: user.role_id,
      handle: user.handle,
      email: user.email,
      display_name: user.display_name,
      bio: user.bio,
      avatar_url: user.avatar_url ?? null,
      preferred_language: user.preferred_language ?? 'vi',
      email_verified: Boolean(verifiedAt),
    };
  }

  // Bước 1: Tạo tài khoản (email + password)
  async register(dto: RegisterPayload) {
    const email = (dto.email || '').trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new BadRequestException('Địa chỉ email không hợp lệ.');
    }

    const password = String(dto.password ?? '');
    if (password.length < 8) {
      throw new BadRequestException('Mật khẩu phải có ít nhất 8 ký tự.');
    }

    const existedEmail = await this.userRepo
      .createQueryBuilder('u')
      .where('LOWER(u.email) = :email', { email })
      .getOne();

    if (existedEmail) {
      throw new BadRequestException('Email này đã được đăng ký. Vui lòng đăng nhập.');
    }

    const handle = await this.generateUniqueHandle(undefined, email);
    const displayName = email.split('@')[0] || 'user';
    const role = await this.resolveDefaultUserRole();
    const password_hash = await bcrypt.hash(password, 10);

    const saved = await this.userRepo.save(
      this.userRepo.create({
        role_id: role.id,
        handle,
        email,
        password_hash,
        display_name: displayName,
        bio: null,
        avatar_url: null,
        preferred_language: dto.preferred_language || 'vi',
      }),
    );

    return {
      success: true,
      next_step: 'verify-email',
      message: 'Tạo tài khoản thành công. Vui lòng xác thực email.',
      token: `token-${saved.id}-${Date.now()}`,
      user: this.formatUser(saved),
    };
  }

  // Bước 2: Xác thực email (stub tạm cho đồ án, sẵn sàng nối SMTP/OTP thật)
  async verifyEmail(dto: { email?: string; otp?: string; code?: string }) {
    const email = (dto.email || '').trim().toLowerCase();
    const otp = String(dto.otp ?? dto.code ?? '').trim();

    if (!email) {
      throw new BadRequestException('Thiếu địa chỉ email cần xác thực.');
    }
    if (!/^\d{6}$/.test(otp)) {
      throw new BadRequestException('Mã OTP phải gồm 6 chữ số.');
    }

    const user = await this.userRepo
      .createQueryBuilder('u')
      .where('LOWER(u.email) = :email', { email })
      .getOne();

    if (!user) {
      throw new NotFoundException('Không tìm thấy tài khoản tương ứng với email.');
    }

    if ('email_verified_at' in user) {
      (user as User & { email_verified_at?: Date | null }).email_verified_at = new Date();
      await this.userRepo.save(user);
    }

    return {
      success: true,
      next_step: 'profile',
      message: 'Xác thực email thành công. Vui lòng hoàn thiện hồ sơ.',
      user: this.formatUser(user),
    };
  }

  async resendOtp(dto: { email?: string }) {
    const email = (dto.email || '').trim().toLowerCase();
    if (!email) {
      throw new BadRequestException('Thiếu địa chỉ email.');
    }

    return {
      success: true,
      message: 'Đã gửi lại mã xác thực (chế độ tạm).',
    };
  }

  // Bước 3: Cập nhật tên hiển thị, handle, tiểu sử, ảnh đại diện
  async completeOnboarding(dto: CompleteProfilePayload) {
    const email = (dto.email || '').trim().toLowerCase();
    if (!email) {
      throw new BadRequestException('Thiếu địa chỉ email để hoàn thiện hồ sơ.');
    }

    const user = await this.userRepo
      .createQueryBuilder('u')
      .where('LOWER(u.email) = :email', { email })
      .getOne();

    if (!user) {
      throw new NotFoundException('Tài khoản chưa tồn tại. Vui lòng đăng ký ở bước 1.');
    }

    if (dto.handle !== undefined && dto.handle.trim() !== '') {
      user.handle = await this.generateUniqueHandle(dto.handle, email, user.id);
    }

    if (dto.display_name !== undefined) {
      const cleanName = dto.display_name.trim();
      if (!cleanName) {
        throw new BadRequestException('Tên hiển thị không được để trống.');
      }
      user.display_name = cleanName;
    }

    if (dto.bio !== undefined) {
      user.bio = dto.bio?.trim() || null;
    }

    if (dto.avatar_url !== undefined) {
      user.avatar_url = dto.avatar_url || null;
    }

    if (dto.preferred_language) {
      user.preferred_language = dto.preferred_language;
    }

    const updated = await this.userRepo.save(user);

    return {
      success: true,
      message: 'Hoàn tất thiết lập hồ sơ thành công.',
      token: `token-${updated.id}-${Date.now()}`,
      user: this.formatUser(updated),
    };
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
        user.ban_reason ? `Tài khoản đã bị khóa: ${user.ban_reason}` : 'Tài khoản đã bị khóa.',
      );
    }

    const matched = await bcrypt.compare(password, user.password_hash);
    if (!matched) {
      throw new UnauthorizedException('Email hoặc mật khẩu không chính xác.');
    }

    return {
      success: true,
      message: 'Đăng nhập thành công.',
      token: `token-${user.id}-${Date.now()}`,
      user: this.formatUser(user),
    };
  }
}
