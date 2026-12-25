import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Notification } from '../entities/notifications.entity';

export interface CreateNotificationInput {
  userId: number;
  actorId?: number | null;
  type: string;
  message: string;
  targetUrl?: string | null;
}

@Injectable()
export class NotificationsService {
  constructor(
    @InjectRepository(Notification)
    private readonly notificationRepo: Repository<Notification>,
  ) {}

  async create(input: CreateNotificationInput): Promise<Notification | null> {
    if (!input.userId || input.actorId === input.userId) return null;
    const targetUrl = input.targetUrl?.slice(0, 255) ?? null;
    if (targetUrl) {
      const existing = await this.notificationRepo.findOne({
        where: { user_id: input.userId, actor_id: input.actorId ?? null, type: input.type.slice(0, 64), target_url: targetUrl },
      });
      if (existing) return existing;
    }
    return this.notificationRepo.save(this.notificationRepo.create({
      user_id: input.userId,
      actor_id: input.actorId ?? null,
      type: input.type.slice(0, 64),
      message: input.message,
      target_url: targetUrl,
      is_read: false,
    }));
  }

  async getNotifications(userIdRaw: string | number) {
    const userId = Number(userIdRaw);
    await this.syncRecentEvents(userId);
    const notifications = await this.notificationRepo.find({
      where: { user_id: userId },
      order: { created_at: 'DESC', id: 'DESC' },
      take: 50,
    });
    const actorIds = Array.from(new Set(notifications.map((item) => item.actor_id).filter((id): id is number => id != null)));
    const actors = actorIds.length
      ? await this.notificationRepo.manager.query(
          `SELECT id, display_name, handle, avatar_url FROM users WHERE id IN (${actorIds.map(() => '?').join(',')})`,
          actorIds,
        )
      : [];
    const byId = new Map<number, Record<string, unknown>>(actors.map((actor: Record<string, unknown>) => [Number(actor['id']), actor]));
    return {
      success: true,
      unread_count: notifications.filter((item) => !item.is_read).length,
      data: notifications.map((item) => {
        const actor = item.actor_id ? byId.get(item.actor_id) : undefined;
        return {
          id: item.id,
          type: item.type,
          actor_name: actor?.['display_name'] ?? 'TTDN',
          actor_handle: actor?.['handle'] ?? '',
          actor_avatar: actor?.['avatar_url'] ?? null,
          message: item.message,
          target_url: item.target_url,
          created_at: item.created_at,
          is_read: item.is_read,
        };
      }),
    };
  }

  private async syncRecentEvents(userId: number): Promise<void> {
    const query = (sql: string, params: unknown[] = []) => this.notificationRepo.manager.query(sql, params);
    const follows = await query(
      `SELECT f.follower_id, u.handle FROM follows f JOIN users u ON u.id = f.follower_id WHERE f.following_id = ? ORDER BY f.created_at DESC LIMIT 50`,
      [userId],
    );
    for (const row of follows) await this.create({ userId, actorId: Number(row.follower_id), type: 'follow', message: 'started following you', targetUrl: `profile/${row.follower_id}` });
    const reactions = await query(
      `SELECT r.id, r.user_id, p.slug FROM reactions r JOIN posts p ON r.target_type = 'post' AND r.target_id = p.id WHERE p.author_id = ? AND r.user_id <> ? ORDER BY r.created_at DESC LIMIT 50`,
      [userId, userId],
    );
    for (const row of reactions) await this.create({ userId, actorId: Number(row.user_id), type: 'reaction', message: 'reacted to your post', targetUrl: `post/${encodeURIComponent(String(row.slug || ''))}?reactionId=${row.id}` });
    const comments = await query(
      `SELECT c.id, c.user_id, p.slug FROM comments c JOIN posts p ON p.id = c.post_id WHERE p.author_id = ? AND c.user_id <> ? AND COALESCE(c.is_deleted, 0) = 0 ORDER BY c.created_at DESC LIMIT 50`,
      [userId, userId],
    );
    for (const row of comments) await this.create({ userId, actorId: Number(row.user_id), type: 'comment', message: 'commented on your post', targetUrl: `post/${encodeURIComponent(String(row.slug || ''))}?commentId=${row.id}` });
    const reports = await query(
      `SELECT id, reporter_id, handled_by, status, handle_note FROM reports WHERE reporter_id = ? AND status <> 'pending' ORDER BY COALESCE(handled_at, created_at) DESC LIMIT 50`,
      [userId],
    );
    for (const row of reports) await this.create({ userId, actorId: row.handled_by == null ? null : Number(row.handled_by), type: 'report_handled', message: `Your report was ${row.status}${row.handle_note ? `: ${row.handle_note}` : ''}`, targetUrl: `reports/${row.id}` });
    const moderation = await query(
      `SELECT r.id, r.handled_by, r.action, r.handle_note, p.slug, p.title FROM reports r JOIN posts p ON r.target_type = 'post' AND r.target_id = p.id WHERE p.author_id = ? AND r.status = 'resolved' AND r.action IN ('delete_target','delete_content','warn','ban_user') ORDER BY r.handled_at DESC LIMIT 50`,
      [userId],
    );
    for (const row of moderation) await this.create({ userId, actorId: row.handled_by == null ? null : Number(row.handled_by), type: 'moderation_action', message: `Moderation action for “${row.title || row.slug}”: ${row.action}${row.handle_note ? ` — ${row.handle_note}` : ''}`, targetUrl: `post/${encodeURIComponent(String(row.slug || ''))}?reportId=${row.id}` });
  }

  async markOneRead(userId: number, notificationId: number) {
    const result = await this.notificationRepo.update(
      { id: notificationId, user_id: userId, is_read: false },
      { is_read: true },
    );
    return { success: true, updated: result.affected ?? 0 };
  }

  async markAllRead(userId: number) {
    const result = await this.notificationRepo.update(
      { user_id: userId, is_read: false },
      { is_read: true },
    );
    return { success: true, updated: result.affected ?? 0, unread_count: 0 };
  }
}
