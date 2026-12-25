import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Not, Repository } from 'typeorm';
import { User } from '../entities/user.entity';
import { Post, PostStatus } from '../entities/post.entity';
import { Language } from '../entities/language.entity';
import { UiTranslation } from '../entities/ui-translation.entity';
import { CreateLanguageDto, UpdateLanguageDto } from './dto/language.dto';

@Injectable()
export class AdminService {
  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Post)
    private readonly postRepo: Repository<Post>,
    @InjectRepository(Language)
    private readonly langRepo: Repository<Language>,
    @InjectRepository(UiTranslation)
    private readonly translationRepo: Repository<UiTranslation>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
  ) {}

  async listUsers() {
    const users = await this.userRepo.find({
      select: [
        'id',
        'role_id',
        'handle',
        'email',
        'display_name',
        'bio',
        'preferred_language',
        'banned_at',
        'ban_reason',
        'created_at',
      ],
      order: { id: 'DESC' },
    });
    return { success: true, users };
  }

  async toggleBan(userId: string, action: 'ban' | 'unban', reason?: string) {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('Không tìm thấy người dùng.');

    if (action === 'ban') {
      user.banned_at = new Date();
      user.ban_reason = reason?.trim() || 'Vi phạm điều khoản';
    } else {
      user.banned_at = null;
      user.ban_reason = null;
    }

    await this.userRepo.save(user);
    return {
      success: true,
      message: action === 'ban' ? 'Đã khóa tài khoản.' : 'Đã mở khóa tài khoản.',
    };
  }

  async listPendingPosts() {
    const posts = await this.postRepo.find({
      where: { status: 'pending' },
      order: { created_at: 'DESC' },
    });
    return { success: true, posts };
  }

  async moderatePost(
    postId: string,
    status: Extract<PostStatus, 'published' | 'rejected'>,
    adminId?: string,
    rejectionReason?: string,
  ) {
    const post = await this.postRepo.findOne({ where: { id: postId } });
    if (!post) throw new NotFoundException('Không tìm thấy bài viết.');

    post.status = status;
    post.reviewed_by = adminId || null;
    post.reviewed_at = new Date();
    post.reject_reason =
      status === 'rejected'
        ? rejectionReason?.trim() || 'Không đạt chuẩn kiểm duyệt'
        : null;
    if (status === 'published') post.published_at = new Date();

    await this.postRepo.save(post);
    return {
      success: true,
      message: `Bài viết chuyển sang trạng thái "${status}".`,
    };
  }

  async listLanguages() {
    const languages = await this.langRepo.find({ order: { id: 'ASC' } });
    return { success: true, languages };
  }

  async createLanguage(dto: CreateLanguageDto) {
    const code = dto.code.trim().toLowerCase();
    if (await this.langRepo.findOne({ where: { code } })) {
      throw new ConflictException('Mã ngôn ngữ đã tồn tại.');
    }
    const created = await this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(Language);
      if (dto.is_default) await repo.update({ is_default: true }, { is_default: false });
      return repo.save(repo.create({
        code,
        name: dto.name.trim(),
        is_default: dto.is_default ?? false,
        is_active: dto.is_active ?? true,
      }));
    });
    return { success: true, language: created };
  }

  async updateLanguage(id: number, dto: UpdateLanguageDto) {
    const updated = await this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(Language);
      const language = await repo.findOne({ where: { id } });
      if (!language) throw new NotFoundException('Không tìm thấy ngôn ngữ.');
      const code = dto.code?.trim().toLowerCase();
      if (code && code !== language.code && await repo.findOne({ where: { code } })) {
        throw new ConflictException('Mã ngôn ngữ đã tồn tại.');
      }
      if (dto.is_default) await repo.update({ id: Not(id), is_default: true }, { is_default: false });
      if (code) language.code = code;
      if (dto.name !== undefined) language.name = dto.name.trim();
      if (dto.is_active !== undefined) language.is_active = dto.is_active;
      if (dto.is_default !== undefined) language.is_default = dto.is_default;
      return repo.save(language);
    });
    return { success: true, language: updated };
  }

  async deleteLanguage(id: number) {
    const language = await this.langRepo.findOne({ where: { id } });
    if (!language) throw new NotFoundException('Không tìm thấy ngôn ngữ.');
    const usedByPosts = await this.postRepo.count({ where: { language_id: id } });
    if (usedByPosts > 0) {
      throw new ConflictException('Ngôn ngữ đang được dùng bởi bài viết; hãy tắt thay vì xóa.');
    }
    const usedByTranslations = await this.translationRepo.count({ where: { language_id: id } });
    if (usedByTranslations > 0 || language.is_default) {
      throw new ConflictException('Ngôn ngữ mặc định hoặc đang được dịch; hãy tắt thay vì xóa.');
    }
    await this.langRepo.remove(language);
    return { success: true };
  }
}
