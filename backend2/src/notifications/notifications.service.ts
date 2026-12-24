import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

export interface CreateReportNotificationInput {
  userId?: number | null;
  actorId?: number | null;
  type?: 'report_handled' | 'moderation_action';
  message?: string;
  targetUrl?: string | null;
}

@Injectable()
export class NotificationsService {
  constructor(private readonly dataSource: DataSource) {}

  private parseUserId(raw?: string | number | null): number | null {
    if (raw == null || raw === '') return null;
    const n = Number(raw);
    return Number.isSafeInteger(n) && n > 0 ? n : null;
  }

  private async safeQuery(sql: string, params: any[]): Promise<Array<any>> {
    try {
      const rows = await this.dataSource.query(sql, params);
      return Array.isArray(rows) ? rows : [];
    } catch (err: any) {
      console.error('[NotificationsService SQL error]', err?.message || err, {
        params,
        sql,
      });
      return [];
    }
  }

  // Không tạo bảng notifications mới: thông báo kiểm duyệt được suy diễn trực tiếp từ bảng reports
  async createReportNotification(_input: CreateReportNotificationInput) {
    return { success: true, persisted: false };
  }

  async markAllRead(userIdRaw?: string | number | null) {
    const userId = this.parseUserId(userIdRaw);
    if (!userId) return { success: false, unread_count: 0 };
    return { success: true, unread_count: 0 };
  }

  async getNotifications(userIdRaw?: string | number | null) {
    const userId = this.parseUserId(userIdRaw);
    if (!userId) {
      console.warn('[NotificationsService] Invalid/missing userId:', userIdRaw);
      return { success: true, unread_count: 0, data: [] };
    }

    const items: Array<{
      id: string;
      type: 'follow' | 'reaction' | 'comment' | 'report_handled' | 'moderation_action';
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
       INNER JOIN users u ON CAST(u.id AS UNSIGNED) = CAST(f.follower_id AS UNSIGNED)
       WHERE CAST(f.following_id AS UNSIGNED) = ?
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
       INNER JOIN posts p ON CAST(p.id AS UNSIGNED) = CAST(r.target_id AS UNSIGNED)
         AND LOWER(r.target_type) = 'post'
       INNER JOIN users u ON CAST(u.id AS UNSIGNED) = CAST(r.user_id AS UNSIGNED)
       WHERE CAST(p.author_id AS UNSIGNED) = ?
         AND CAST(r.user_id AS UNSIGNED) <> ?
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

    // 3. Ai đó bình luận bài viết của mình
    const comments = await this.safeQuery(
      `SELECT c.id, c.user_id, c.post_id, c.created_at,
              u.display_name, u.handle, u.avatar_url, p.title, p.slug
       FROM comments c
       INNER JOIN posts p ON CAST(p.id AS UNSIGNED) = CAST(c.post_id AS UNSIGNED)
       INNER JOIN users u ON CAST(u.id AS UNSIGNED) = CAST(c.user_id AS UNSIGNED)
       WHERE CAST(p.author_id AS UNSIGNED) = ?
         AND CAST(c.user_id AS UNSIGNED) <> ?
         AND COALESCE(c.is_deleted, 0) = 0
         AND c.deleted_at IS NULL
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

    // 4. Kết quả xử lý báo cáo cho người báo cáo
    const handledReports = await this.safeQuery(
      `SELECT r.id, r.status, r.action, r.handle_note, r.handled_at, r.handled_by,
              r.target_type, r.target_id,
              u.display_name, u.handle, u.avatar_url,
              p.slug AS post_slug, p.title AS post_title
       FROM reports r
       LEFT JOIN users u ON CAST(u.id AS UNSIGNED) = CAST(r.handled_by AS UNSIGNED)
       LEFT JOIN posts p ON CAST(p.id AS UNSIGNED) = CAST(r.target_id AS UNSIGNED) AND r.target_type = 'post'
       WHERE CAST(r.reporter_id AS UNSIGNED) = ? AND r.status <> 'pending'
       ORDER BY COALESCE(r.handled_at, r.created_at) DESC, r.id DESC
       LIMIT 15`,
      [userId],
    );
    for (const r of handledReports) {
      const timeKey = r.handled_at || r.id;
      const noteText = r.handle_note ? ` — Ghi chú: ${r.handle_note}` : '';
      const msg =
        r.status === 'dismissed'
          ? `đã bác bỏ báo cáo #${r.id} của bạn${noteText}`
          : `đã xử lý báo cáo #${r.id} (${r.action || 'resolved'})${noteText}`;

      items.push({
        id: `report-reporter-${r.id}-${timeKey}`,
        type: 'report_handled',
        actor_name: r.display_name || 'Quản trị viên',
        actor_handle: r.handle || 'admin',
        actor_avatar: r.avatar_url || 'https://i.pravatar.cc/150?u=admin',
        message: msg,
        target_url: r.post_slug
          ? `post-detail.html?slug=${encodeURIComponent(r.post_slug)}`
          : 'index.html',
        created_at: r.handled_at || new Date().toISOString(),
      });
    }

    // 5. Thông báo chế tài cho tác giả bài viết bị báo cáo
    const penalizedPosts = await this.safeQuery(
      `SELECT r.id, r.action, r.handle_note, r.handled_at, r.handled_by,
              p.slug AS post_slug, p.title AS post_title,
              u.display_name, u.handle, u.avatar_url
       FROM reports r
       INNER JOIN posts p ON CAST(p.id AS UNSIGNED) = CAST(r.target_id AS UNSIGNED) AND r.target_type = 'post'
       LEFT JOIN users u ON CAST(u.id AS UNSIGNED) = CAST(r.handled_by AS UNSIGNED)
       WHERE CAST(p.author_id AS UNSIGNED) = ?
         AND r.status = 'resolved'
         AND r.action IN ('delete_target', 'warn', 'ban_user')
       ORDER BY COALESCE(r.handled_at, r.created_at) DESC, r.id DESC
       LIMIT 15`,
      [userId],
    );
    for (const r of penalizedPosts) {
      const timeKey = r.handled_at || r.id;
      const actionLabel =
        r.action === 'ban_user'
          ? 'tài khoản bị khóa'
          : r.action === 'warn'
            ? 'nhận cảnh cáo kiểm duyệt'
            : 'bài viết bị gỡ';
      const noteText = r.handle_note ? ` (${r.handle_note})` : '';

      items.push({
        id: `report-author-${r.id}-${timeKey}`,
        type: 'moderation_action',
        actor_name: r.display_name || 'Quản trị viên',
        actor_handle: r.handle || 'admin',
        actor_avatar: r.avatar_url || 'https://i.pravatar.cc/150?u=admin',
        message: `Thông báo kiểm duyệt: ${actionLabel} cho "${r.post_title || r.post_slug || `#${r.id}`}"${noteText}`,
        target_url: 'my-posts.html',
        created_at: r.handled_at || new Date().toISOString(),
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

