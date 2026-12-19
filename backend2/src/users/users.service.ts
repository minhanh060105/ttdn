import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../entities/user.entity';

interface UpdateProfileDto {
  display_name?: string;
  handle?: string;
  bio?: string | null;
  avatar_url?: string | null;
  preferred_language?: string;
}

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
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

  private formatUser(user: User) {
    return {
      id: user.id,
      role_id: user.role_id,
      handle: user.handle,
      email: user.email,
      display_name: user.display_name,
      bio: user.bio,
      avatar_url: user.avatar_url ?? null,
      preferred_language: user.preferred_language ?? 'vi',
    };
  }

  private async findEntity(identifier: string): Promise<User> {
    const clean = (identifier || '').trim();
    const isNumericId = /^\d+$/.test(clean);

    const user = await this.userRepo
      .createQueryBuilder('u')
      .where(isNumericId ? 'u.id = :id' : 'LOWER(u.handle) = :handle', {
        id: Number(clean),
        handle: clean.toLowerCase(),
      })
      .getOne();

    if (!user) {
      throw new NotFoundException('Không tìm thấy người dùng.');
    }
    return user;
  }

  async findByIdentifier(identifier: string) {
    const user = await this.findEntity(identifier);
    return { success: true, user: this.formatUser(user) };
  }

  async updateProfile(identifier: string, dto: UpdateProfileDto) {
    const user = await this.findEntity(identifier);

    if (dto.handle !== undefined && dto.handle.trim() !== '') {
      const nextHandle = this.sanitizeHandle(dto.handle);
      if (nextHandle.length < 2) {
        throw new BadRequestException('Handle phải có ít nhất 2 ký tự.');
      }
      const conflict = await this.userRepo
        .createQueryBuilder('u')
        .where('LOWER(u.handle) = :handle AND u.id != :id', {
          handle: nextHandle,
          id: user.id,
        })
        .getOne();
      if (conflict) {
        throw new BadRequestException('Handle đã có người sử dụng.');
      }
      user.handle = nextHandle;
    }

    if (dto.display_name !== undefined) {
      const name = dto.display_name.trim();
      if (!name) {
        throw new BadRequestException('Tên hiển thị không được để trống.');
      }
      user.display_name = name;
    }

    if (dto.bio !== undefined) {
      user.bio = dto.bio ? dto.bio.trim() : null;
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
      message: 'Cập nhật hồ sơ thành công.',
      user: this.formatUser(updated),
    };
  }
}