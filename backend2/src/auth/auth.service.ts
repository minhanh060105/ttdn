import {
  Injectable,
  BadRequestException,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import { User } from '../entities/user.entity';
import { Role } from '../entities/role.entity';

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Role)
    private readonly roleRepo: Repository<Role>,
  ) {}

  async register(dto: {
    email: string;
    password?: string;
    handle: string;
    display_name: string;
    bio?: string;
    preferred_language?: string;
  }) {
    const email = dto.email?.trim().toLowerCase();
    const handle = dto.handle?.replace(/^@/, '').trim().toLowerCase();
    const displayName = dto.display_name?.trim();

    if (!email || !handle || !displayName) {
      throw new BadRequestException('Thiếu email, handle hoặc display_name.');
    }

    const existed = await this.userRepo
      .createQueryBuilder('u')
      .where('LOWER(u.email) = :email OR LOWER(u.handle) = :handle', { email, handle })
      .getOne();

    if (existed) {
      throw new BadRequestException('Email hoặc handle đã được sử dụng.');
    }

    let role = await this.roleRepo.findOne({ where: { code: 'user' } });
    if (!role) {
      role = await this.roleRepo.save({
        code: 'user',
        name: 'User',
        description: 'Tài khoản người dùng mặc định',
      });
    }

    const password_hash = await bcrypt.hash(dto.password || 'Password@123', 10);

    const saved = await this.userRepo.save(
      this.userRepo.create({
        role_id: role.id,
        handle,
        email,
        password_hash,
        display_name: displayName,
        bio: dto.bio?.trim() || null,
        preferred_language: dto.preferred_language || 'vi',
      }),
    );

    return {
      success: true,
      message: 'Đăng ký tài khoản thành công.',
      user: {
        id: saved.id,
        role_id: saved.role_id,
        handle: saved.handle,
        email: saved.email,
        display_name: saved.display_name,
        bio: saved.bio,
        preferred_language: saved.preferred_language,
      },
    };
  }

  async login(dto: { email: string; password?: string }) {
    const email = dto.email?.trim().toLowerCase();
    if (!email) {
      throw new BadRequestException('Vui lòng nhập email.');
    }

    const user = await this.userRepo
      .createQueryBuilder('u')
      .where('LOWER(u.email) = :email AND u.deleted_at IS NULL', { email })
      .getOne();

    if (!user) {
      throw new UnauthorizedException('Email hoặc mật khẩu không chính xác.');
    }

    if (user.banned_at) {
      throw new ForbiddenException(
        user.ban_reason ? `Tài khoản đã bị khóa: ${user.ban_reason}` : 'Tài khoản đã bị khóa.',
      );
    }

    if (dto.password) {
      const matched = await bcrypt.compare(dto.password, user.password_hash);
      if (!matched) {
        throw new UnauthorizedException('Email hoặc mật khẩu không chính xác.');
      }
    }

    return {
      success: true,
      message: 'Đăng nhập thành công.',
      token: `token-${user.id}-${Date.now()}`,
      user: {
        id: user.id,
        role_id: user.role_id,
        handle: user.handle,
        email: user.email,
        display_name: user.display_name,
        bio: user.bio,
        preferred_language: user.preferred_language,
      },
    };
  }
}