import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Post } from '../entities/post.entity';

interface Actor {
  userId: number | null;
  role: string;
}

@Injectable()
export class PostsService {
  constructor(
    @InjectRepository(Post)
    private readonly postRepo: Repository<Post>,
    private readonly dataSource: DataSource,
  ) {}

  private toSlug(input: string): string {
    const base = (input || 'bai-viet')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80);
    return `${base || 'bai-viet'}-${Date.now().toString().slice(-5)}`;
  }

  private assertAuthorOrAdmin(post: Post, actor: Actor) {
    if (!actor.userId) {
      throw new ForbiddenException('Thiếu thông tin người dùng.');
    }
    const isAdmin = actor.role === 'admin';
    const isOwner = Number(post.author_id) === Number(actor.userId);
    if (!isAdmin && !isOwner) {
      throw new ForbiddenException('Bạn không có quyền thao tác trên bài viết này.');
    }
  }

  private async resolvePublicationId(authorId: number): Promise<string> {
    const rows: Array<{ id: string | number }> = await this.dataSource
      .query(
        'SELECT id FROM publications WHERE author_id = ? OR user_id = ? ORDER BY id ASC LIMIT 1',
        [authorId, authorId],
      )
      .catch(() => []);
    if (rows?.[0]?.id != null) {
      return String(rows[0].id);
    }

    const fallback: Array<{ id: string | number }> = await this.dataSource
      .query('SELECT id FROM publications ORDER BY id ASC LIMIT 1')
      .catch(() => []);
    if (fallback?.[0]?.id != null) {
      return String(fallback[0].id);
    }

    throw new BadRequestException(
      'Không tìm thấy publication_id hợp lệ trong bảng publications.',
    );
  }

  private async resolveLanguageCode(languageId: number): Promise<string> {
    const rows: Array<{ code?: string }> = await this.dataSource
      .query('SELECT code FROM languages WHERE id = ? LIMIT 1', [languageId])
      .catch(() => []);
    const code = rows?.[0]?.code;
    if (code) return String(code).toLowerCase();
    return languageId === 2 ? 'en' : 'vi';
  }

  async findPublished(q?: string) {
    const qb = this.postRepo
      .createQueryBuilder('p')
      .where('p.status = :status', { status: 'published' })
      .orderBy('p.published_at', 'DESC')
      .addOrderBy('p.id', 'DESC');

    if (q && q.trim()) {
      const kw = `%${q.trim().toLowerCase()}%`;
      qb.andWhere('(LOWER(p.title) LIKE :kw OR LOWER(p.content) LIKE :kw)', { kw });
    }

    const items = await qb.getMany();
    return { success: true, data: items };
  }

  async findMine(userId: number, status?: string) {
    if (!userId || !Number.isFinite(userId)) {
      throw new BadRequestException('Thiếu userId hợp lệ.');
    }

    const qb = this.postRepo
      .createQueryBuilder('p')
      .where('p.author_id = :userId', { userId })
      .orderBy('p.updated_at', 'DESC')
      .addOrderBy('p.id', 'DESC');

    if (status && ['draft', 'pending', 'published', 'rejected'].includes(status)) {
      qb.andWhere('p.status = :status', { status });
    }

    const items = await qb.getMany();
    return { success: true, data: items };
  }

  async create(
    actor: Actor,
    dto: {
      title: string;
      slug?: string;
      content?: string;
      content_html?: string;
      thumbnail_url?: string | null;
      cover_image?: string | null;
      category_id?: number | null;
      language_id?: number | null;
      publication_id?: number | string | null;
      status?: 'draft' | 'pending';
    },
  ) {
    if (!actor.userId) {
      throw new ForbiddenException('Vui lòng đăng nhập để tạo bài viết.');
    }
    if (actor.role !== 'blogger' && actor.role !== 'admin') {
      throw new ForbiddenException('Chỉ tài khoản Blogger hoặc Admin mới được tạo bài viết.');
    }

    const title = (dto.title || '').trim();
    const content = (dto.content ?? dto.content_html ?? '').trim();
    if (!title) throw new BadRequestException('Tiêu đề bài viết không được để trống.');
    if (!content) throw new BadRequestException('Nội dung bài viết không được để trống.');

    const targetStatus = dto.status === 'draft' ? 'draft' : 'pending';
    const languageId = dto.language_id != null ? Number(dto.language_id) : 1;
    const originalLanguage = await this.resolveLanguageCode(languageId);
    const publicationId =
      dto.publication_id != null && String(dto.publication_id).trim() !== ''
        ? String(dto.publication_id)
        : await this.resolvePublicationId(actor.userId);

    const entity = this.postRepo.create({
      author_id: String(actor.userId),
      publication_id: publicationId,
      category_id: dto.category_id != null ? Number(dto.category_id) : null,
      language_id: languageId,
      original_language: originalLanguage,
      title,
      slug: dto.slug?.trim() || this.toSlug(title),
      content,
      thumbnail_url: dto.thumbnail_url ?? dto.cover_image ?? null,
      status: targetStatus,
      reviewed_by: null,
      reviewed_at: null,
      reject_reason: null,
      published_at: null,
    });

    const saved = await this.postRepo.save(entity);
    return {
      success: true,
      message: targetStatus === 'draft' ? 'Đã lưu bản nháp.' : 'Đã gửi bài viết chờ kiểm duyệt.',
      data: saved,
    };
  }

  async updateMine(
    id: number,
    actor: Actor,
    dto: {
      title?: string;
      slug?: string;
      content?: string;
      content_html?: string;
      thumbnail_url?: string | null;
      cover_image?: string | null;
      category_id?: number | null;
      language_id?: number | null;
      status?: 'draft' | 'pending';
    },
  ) {
    const post = await this.postRepo.findOne({ where: { id: String(id) } });
    if (!post) throw new NotFoundException('Không tìm thấy bài viết.');
    this.assertAuthorOrAdmin(post, actor);

    if (dto.title !== undefined) {
      const t = dto.title.trim();
      if (!t) throw new BadRequestException('Tiêu đề không được để trống.');
      post.title = t;
    }
    if (dto.slug !== undefined && dto.slug.trim()) {
      post.slug = dto.slug.trim();
    }
    if (dto.content !== undefined || dto.content_html !== undefined) {
      post.content = dto.content ?? dto.content_html ?? '';
    }
    if (dto.thumbnail_url !== undefined || dto.cover_image !== undefined) {
      post.thumbnail_url = dto.thumbnail_url ?? dto.cover_image ?? null;
    }
    if (dto.category_id !== undefined) {
      post.category_id = dto.category_id != null ? Number(dto.category_id) : null;
    }
    if (dto.language_id !== undefined && dto.language_id != null) {
      post.language_id = Number(dto.language_id);
      post.original_language = await this.resolveLanguageCode(post.language_id);
    }

    if (dto.status === 'draft') {
      post.status = 'draft';
    } else if (dto.status === 'pending') {
      post.status = 'pending';
      post.reject_reason = null;
    }

    const saved = await this.postRepo.save(post);
    return { success: true, message: 'Đã cập nhật bài viết.', data: saved };
  }

  async deleteMine(id: number, actor: Actor) {
    const post = await this.postRepo.findOne({ where: { id: String(id) } });
    if (!post) throw new NotFoundException('Không tìm thấy bài viết.');
    this.assertAuthorOrAdmin(post, actor);

    await this.postRepo.delete({ id: String(id) });
    return { success: true, message: 'Đã xóa bài viết.' };
  }

  async deleteCommentOnMyPost(postId: number, commentId: number, actor: Actor) {
    const post = await this.postRepo.findOne({ where: { id: String(postId) } });
    if (!post) throw new NotFoundException('Không tìm thấy bài viết.');
    this.assertAuthorOrAdmin(post, actor);

    const result = await this.dataSource
      .createQueryBuilder()
      .delete()
      .from('comments')
      .where('id = :commentId AND post_id = :postId', { commentId, postId })
      .execute();

    if (!result.affected) {
      throw new NotFoundException('Không tìm thấy bình luận trên bài viết này.');
    }
    return { success: true, message: 'Đã xóa bình luận.' };
  }

  async findForAdmin(status?: string) {
    const qb = this.postRepo
      .createQueryBuilder('p')
      .orderBy('p.created_at', 'DESC')
      .addOrderBy('p.id', 'DESC');

    if (status && ['draft', 'pending', 'published', 'rejected'].includes(status)) {
      qb.andWhere('p.status = :status', { status });
    }
    const items = await qb.getMany();
    return { success: true, data: items };
  }

  async reviewPost(
    id: number,
    nextStatus: 'published' | 'rejected',
    reviewerId: number | null,
    rejectReason?: string,
  ) {
    const post = await this.postRepo.findOne({ where: { id: String(id) } });
    if (!post) throw new NotFoundException('Không tìm thấy bài viết.');

    if (nextStatus === 'rejected') {
      const reason = (rejectReason || '').trim();
      if (!reason) {
        throw new BadRequestException('Vui lòng nhập lý do từ chối bài viết.');
      }
      post.status = 'rejected';
      post.reject_reason = reason;
      post.published_at = null;
    } else {
      post.status = 'published';
      post.reject_reason = null;
      post.published_at = post.published_at || new Date();
    }

    post.reviewed_by = reviewerId != null ? String(reviewerId) : null;
    post.reviewed_at = new Date();

    const saved = await this.postRepo.save(post);
    return {
      success: true,
      message:
        nextStatus === 'published'
          ? 'Đã duyệt và xuất bản bài viết.'
          : 'Đã từ chối bài viết.',
      data: saved,
    };
  }
}
