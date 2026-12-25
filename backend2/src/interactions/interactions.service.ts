import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { NotificationsService } from '../notifications/notifications.service';

const ALLOWED_REACTION_TYPES = ['like', 'love', 'insightful'];

@Injectable()
export class InteractionsService {
  constructor(private readonly dataSource: DataSource, private readonly notifications: NotificationsService) {}

  private parsePositiveInt(raw: any): number | null {
    const n = Number(raw);
    return Number.isSafeInteger(n) && n > 0 ? n : null;
  }

  private async ensurePostExists(postId: number) {
    const rows = await this.dataSource.query(
      `SELECT id, author_id, slug, title FROM posts WHERE id = ? LIMIT 1`,
      [postId],
    );
    if (!rows?.length) {
      throw new NotFoundException('Bài viết không tồn tại.');
    }
    return rows[0];
  }

  // ==================== REACTIONS ====================

  async getPostReactions(postIdRaw: string, currentUserId?: number | null) {
    const postId = this.parsePositiveInt(postIdRaw);
    if (!postId) throw new BadRequestException('ID bài viết không hợp lệ.');

    const rows = await this.dataSource.query(
      `SELECT type, COUNT(*) AS count
       FROM reactions
       WHERE target_type = 'post' AND target_id = ?
       GROUP BY type`,
      [postId],
    );

    const counts: Record<string, number> = { like: 0, love: 0, insightful: 0 };
    let total = 0;
    for (const r of rows || []) {
      const c = Number(r.count || 0);
      if (r.type) counts[String(r.type)] = c;
      total += c;
    }

    let myReaction: string | null = null;
    if (currentUserId) {
      const mine = await this.dataSource.query(
        `SELECT type FROM reactions
         WHERE target_type = 'post' AND target_id = ? AND user_id = ?
         LIMIT 1`,
        [postId, currentUserId],
      );
      if (mine?.length) myReaction = mine[0].type;
    }

    return {
      success: true,
      data: {
        post_id: postId,
        total,
        counts,
        my_reaction: myReaction,
      },
    };
  }

  async togglePostReaction(
    postIdRaw: string,
    userIdRaw: number | null,
    rawType?: string,
  ) {
    const postId = this.parsePositiveInt(postIdRaw);
    if (!postId) throw new BadRequestException('ID bài viết không hợp lệ.');
    if (!userIdRaw) {
      throw new UnauthorizedException('Vui lòng đăng nhập để thả cảm xúc.');
    }

    const type = String(rawType || 'like').trim().toLowerCase();
    if (!ALLOWED_REACTION_TYPES.includes(type)) {
      throw new BadRequestException('Loại cảm xúc không hợp lệ.');
    }

    const post = await this.ensurePostExists(postId);

    const existing = await this.dataSource.query(
      `SELECT id, type FROM reactions
       WHERE target_type = 'post' AND target_id = ? AND user_id = ?
       LIMIT 1`,
      [postId, userIdRaw],
    );

    let action: 'added' | 'removed' | 'updated' = 'added';
    let reactionId: number | string | undefined;
    if (existing?.length) {
      reactionId = existing[0].id;
      if (existing[0].type === type) {
        await this.dataSource.query(`DELETE FROM reactions WHERE id = ?`, [
          existing[0].id,
        ]);
        action = 'removed';
      } else {
        await this.dataSource.query(
          `UPDATE reactions SET type = ?, created_at = NOW() WHERE id = ?`,
          [type, existing[0].id],
        );
        action = 'updated';
      }
    } else {
      const inserted = await this.dataSource.query(
        `INSERT INTO reactions (user_id, target_type, target_id, type, created_at)
         VALUES (?, 'post', ?, ?, NOW())`,
        [userIdRaw, postId, type],
      );
      reactionId = inserted?.insertId;
      action = 'added';
    }

    if (action === 'added') {
      await this.notifications.create({ userId: Number(post.author_id), actorId: Number(userIdRaw), type: 'reaction', message: 'reacted to your post', targetUrl: `post/${encodeURIComponent(post.slug || '')}?reactionId=${reactionId}` });
    }

    const summary = await this.getPostReactions(String(postId), userIdRaw);
    return {
      success: true,
      action,
      data: summary.data,
    };
  }

  // ==================== COMMENTS ====================

  async getPostComments(postIdRaw: string) {
    const postId = this.parsePositiveInt(postIdRaw);
    if (!postId) throw new BadRequestException('ID bài viết không hợp lệ.');

    const rows = await this.dataSource.query(
      `SELECT c.id, c.post_id, c.user_id, c.parent_id, c.content, c.created_at,
              u.display_name, u.handle, u.avatar_url
       FROM comments c
       INNER JOIN users u ON u.id = c.user_id
       WHERE c.post_id = ?
       ORDER BY c.created_at ASC, c.id ASC`,
      [postId],
    );

    return {
      success: true,
      data: (rows || []).map((r: any) => ({
        id: r.id,
        post_id: r.post_id,
        user_id: r.user_id,
        parent_id: r.parent_id ?? null,
        content: r.content,
        created_at: r.created_at,
        author: {
          id: r.user_id,
          display_name: r.display_name,
          handle: r.handle,
          avatar_url: r.avatar_url || null,
        },
      })),
    };
  }

  async createPostComment(
    postIdRaw: string,
    userIdRaw: number | null,
    contentRaw?: string,
    parentIdRaw?: number | string | null,
  ) {
    const postId = this.parsePositiveInt(postIdRaw);
    if (!postId) throw new BadRequestException('ID bài viết không hợp lệ.');
    if (!userIdRaw) {
      throw new UnauthorizedException('Vui lòng đăng nhập để bình luận.');
    }

    const content = String(contentRaw || '').trim();
    if (!content) {
      throw new BadRequestException('Nội dung bình luận không được để trống.');
    }
    if (content.length > 2000) {
      throw new BadRequestException('Bình luận tối đa 2000 ký tự.');
    }

    const post = await this.ensurePostExists(postId);

    const parentId =
      parentIdRaw != null && parentIdRaw !== ''
        ? this.parsePositiveInt(parentIdRaw)
        : null;

    const result = await this.dataSource.query(
      `INSERT INTO comments (post_id, user_id, parent_id, content, created_at)
       VALUES (?, ?, ?, ?, NOW())`,
      [postId, userIdRaw, parentId, content],
    );

    const insertId = result?.insertId;
    await this.notifications.create({ userId: Number(post.author_id), actorId: Number(userIdRaw), type: 'comment', message: 'commented on your post', targetUrl: `post/${encodeURIComponent(post.slug || '')}?commentId=${insertId}` });
    const rows = await this.dataSource.query(
      `SELECT c.id, c.post_id, c.user_id, c.parent_id, c.content, c.created_at,
              u.display_name, u.handle, u.avatar_url
       FROM comments c
       INNER JOIN users u ON u.id = c.user_id
       WHERE c.id = ?
       LIMIT 1`,
      [insertId],
    );

    const r = rows?.[0];
    return {
      success: true,
      data: r
        ? {
            id: r.id,
            post_id: r.post_id,
            user_id: r.user_id,
            parent_id: r.parent_id ?? null,
            content: r.content,
            created_at: r.created_at,
            author: {
              id: r.user_id,
              display_name: r.display_name,
              handle: r.handle,
              avatar_url: r.avatar_url || null,
            },
          }
        : null,
    };
  }
}
