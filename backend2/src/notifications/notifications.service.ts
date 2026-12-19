import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

@Injectable()
export class NotificationsService {
  constructor(private readonly dataSource: DataSource) {}

  private parseUserId(raw?: string | number | null): number | null {
    if (raw == null || raw === '') return null;
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? n : null;
  }

  private async safeQuery(sql: string, params: any[]): Promise<Array<any>> {
    try {
      const rows = await this.dataSource.query(sql, params);
      return Array.isArray(rows) ? rows : [];
    } catch (_) {
      return [];
    }
  }

  async getNotifications(userIdRaw?: string) {
    const userId = this.parseUserId(userIdRaw);
    if (!userId) return { success: true, unread_count: 0, data: [] };

    const items: Array<{
      id: string;
      type: 'follow' | 'reaction' | 'comment';
      actor_name: string;
      actor_handle: string;
      actor_avatar: string;
      message: string;
      target_url: string;
      created_at: string;
    }> = [];

    // 1. Ai đó follow mình
    const follows = await this.safeQuery(
      `SELECT f.follower_id, f.created_at, u.display_name, u.handle, u.avatar_url
       FROM follows f
       INNER JOIN users u ON u.id = f.follower_id
       WHERE f.following_id = ?
       ORDER BY f.created_at DESC
       LIMIT 15`,
      [userId],
    );
    for (const r of follows) {
      items.push({
        id: `follow-${r.follower_id}-${r.created_at}`,
        type: 'follow',
        actor_name: r.display_name,
        actor_handle: r.handle,
        actor_avatar: r.avatar_url || 'https://i.pravatar.cc/150',
        message: 'đã theo dõi bạn',
        target_url: `profile.html?handle=${encodeURIComponent(r.handle)}`,
        created_at: r.created_at,
      });
    }

    // 2. Ai đó thả cảm xúc bài viết của mình
    const reactions = await this.safeQuery(
      `SELECT r.id, r.user_id, r.type AS reaction_type, r.target_id, r.created_at,
              u.display_name, u.handle, u.avatar_url, p.title, p.slug
       FROM reactions r
       INNER JOIN posts p ON p.id = r.target_id AND r.target_type = 'post'
       INNER JOIN users u ON u.id = r.user_id
       WHERE p.author_id = ? AND r.user_id <> ?
       ORDER BY r.created_at DESC
       LIMIT 15`,
      [userId, userId],
    );
    for (const r of reactions) {
      const rxLabel =
        r.reaction_type === 'love'
          ? 'yêu thích'
          : r.reaction_type === 'insightful'
            ? 'đánh giá sâu sắc'
            : 'thích';
      items.push({
        id: `rx-${r.id}`,
        type: 'reaction',
        actor_name: r.display_name,
        actor_handle: r.handle,
        actor_avatar: r.avatar_url || 'https://i.pravatar.cc/150',
        message: `đã ${rxLabel} bài viết "${r.title || r.slug}"`,
        target_url: `post-detail.html?slug=${encodeURIComponent(r.slug || '')}`,
        created_at: r.created_at,
      });
    }

    // 3. Ai đó bình luận bài viết của mình (bỏ c.deleted_at IS NULL)
    const comments = await this.safeQuery(
      `SELECT c.id, c.user_id, c.post_id, c.created_at,
              u.display_name, u.handle, u.avatar_url, p.title, p.slug
       FROM comments c
       INNER JOIN posts p ON p.id = c.post_id
       INNER JOIN users u ON u.id = c.user_id
       WHERE p.author_id = ? AND c.user_id <> ?
       ORDER BY c.created_at DESC
       LIMIT 15`,
      [userId, userId],
    );
    for (const r of comments) {
      items.push({
        id: `cmt-${r.id}`,
        type: 'comment',
        actor_name: r.display_name,
        actor_handle: r.handle,
        actor_avatar: r.avatar_url || 'https://i.pravatar.cc/150',
        message: `đã bình luận bài viết "${r.title || r.slug}"`,
        target_url: `post-detail.html?slug=${encodeURIComponent(r.slug || '')}`,
        created_at: r.created_at,
      });
    }

    items.sort(
      (a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime(),
    );

    const sliced = items.slice(0, 20);
    return {
      success: true,
      unread_count: sliced.length,
      data: sliced,
    };
  }
}
