import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { User } from '../entities/user.entity';
import { Post, PostStatus } from '../entities/post.entity';
import { Language } from '../entities/language.entity';

@Injectable()
export class AdminService {
  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Post)
    private readonly postRepo: Repository<Post>,
    @InjectRepository(Language)
    private readonly langRepo: Repository<Language>,
  ) {}

  async listUsers() {
    const users = await this.userRepo.find({
      where: { deleted_at: IsNull() },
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
    const user = await this.userRepo.findOne({ where: { id: userId, deleted_at: IsNull() } });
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
      where: { status: 'pending', deleted_at: IsNull() },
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
    const post = await this.postRepo.findOne({ where: { id: postId, deleted_at: IsNull() } });
    if (!post) throw new NotFoundException('Không tìm thấy bài viết.');

    post.status = status;
    post.reviewed_by = adminId || null;
    post.reviewed_at = new Date();
    post.rejection_reason =
      status === 'rejected' ? rejectionReason?.trim() || 'Không đạt chuẩn kiểm duyệt' : null;
    if (status === 'published') post.published_at = new Date();

    await this.postRepo.save(post);
    return { success: true, message: `Bài viết chuyển sang trạng thái "${status}".` };
  }

  async listLanguages() {
    const languages = await this.langRepo.find({ order: { id: 'ASC' } });
    return { success: true, languages };
  }
}