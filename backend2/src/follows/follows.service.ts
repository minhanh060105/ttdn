import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { NotificationsService } from '../notifications/notifications.service';

@Injectable()
export class FollowsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly notifications: NotificationsService,
  ) {}

  private parseUserId(raw?: string | number | null): number | null {
    if (raw == null || raw === '') return null;
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? n : null;
  }

  async toggleFollow(followerIdRaw: string | undefined, targetUserIdRaw: string) {
    const followerId = this.parseUserId(followerIdRaw);
    const targetUserId = this.parseUserId(targetUserIdRaw);

    if (!followerId) {
      throw new ForbiddenException('Vui lòng đăng nhập để theo dõi người dùng.');
    }
    if (!targetUserId) {
      throw new BadRequestException('targetUserId không hợp lệ.');
    }
    if (followerId === targetUserId) {
      throw new BadRequestException('Bạn không thể tự theo dõi chính mình.');
    }

    const users: Array<{ id: number }> = await this.dataSource.query(
      'SELECT `id` FROM `users` WHERE `id` = ? LIMIT 1',
      [targetUserId],
    );
    if (!users.length) {
      throw new NotFoundException('Không tìm thấy người dùng cần theo dõi.');
    }

    const existing: Array<{ follower_id: number; following_id: number }> =
      await this.dataSource.query(
        'SELECT `follower_id`, `following_id` FROM `follows` WHERE `follower_id` = ? AND `following_id` = ? LIMIT 1',
        [followerId, targetUserId],
      );

    let following = false;
    if (existing.length > 0) {
      await this.dataSource.query(
        'DELETE FROM `follows` WHERE `follower_id` = ? AND `following_id` = ?',
        [followerId, targetUserId],
      );
      following = false;
    } else {
      await this.dataSource.query(
        'INSERT INTO `follows` (`follower_id`, `following_id`, `created_at`) VALUES (?, ?, NOW())',
        [followerId, targetUserId],
      );
      following = true;
      await this.notifications.create({
        userId: targetUserId,
        actorId: followerId,
        type: 'follow',
        message: 'started following you',
        targetUrl: `profile/${followerId}`,
      });
    }

    const stats = await this.getStats(targetUserId, followerId);
    return {
      success: true,
      following,
      message: following ? 'Đã theo dõi người dùng.' : 'Đã hủy theo dõi người dùng.',
      data: stats,
    };
  }

  async getBatchStats(
    idsRaw?: string | null,
    currentUserIdRaw?: string | number | null,
  ) {
    const ids = Array.from(
      new Set(
        String(idsRaw || '')
          .split(',')
          .map((s) => this.parseUserId(s.trim()))
          .filter((n): n is number => n !== null),
      ),
    ).slice(0, 100);

    if (ids.length === 0) {
      return { success: true, data: [] };
    }

    const currentUserId = this.parseUserId(currentUserIdRaw);
    const placeholders = ids.map(() => '?').join(',');

    const [followersRows, followingRows, mineRows] = await Promise.all([
      this.dataSource
        .query(
          `SELECT \`following_id\` AS \`user_id\`, COUNT(*) AS \`count\`
           FROM \`follows\`
           WHERE \`following_id\` IN (${placeholders})
           GROUP BY \`following_id\``,
          ids,
        )
        .catch(() => []),
      this.dataSource
        .query(
          `SELECT \`follower_id\` AS \`user_id\`, COUNT(*) AS \`count\`
           FROM \`follows\`
           WHERE \`follower_id\` IN (${placeholders})
           GROUP BY \`follower_id\``,
          ids,
        )
        .catch(() => []),
      currentUserId
        ? this.dataSource
            .query(
              `SELECT \`following_id\`
               FROM \`follows\`
               WHERE \`follower_id\` = ? AND \`following_id\` IN (${placeholders})`,
              [currentUserId, ...ids],
            )
            .catch(() => [])
        : Promise.resolve([]),
    ]);

    const followersMap = new Map<number, number>();
    for (const r of followersRows as Array<{ user_id: number | string; count: number | string }>) {
      followersMap.set(Number(r.user_id), Number(r.count || 0));
    }

    const followingCountMap = new Map<number, number>();
    for (const r of followingRows as Array<{ user_id: number | string; count: number | string }>) {
      followingCountMap.set(Number(r.user_id), Number(r.count || 0));
    }

    const isFollowingSet = new Set<number>();
    for (const r of mineRows as Array<{ following_id: number | string }>) {
      isFollowingSet.add(Number(r.following_id));
    }

    return {
      success: true,
      data: ids.map((id) => ({
        user_id: String(id),
        followers_count: followersMap.get(id) ?? 0,
        following_count: followingCountMap.get(id) ?? 0,
        is_following: currentUserId ? isFollowingSet.has(id) : false,
      })),
    };
  }

  async getStats(
    targetUserIdRaw: string | number,
    currentUserIdRaw?: string | number | null,
  ) {
    const targetUserId = this.parseUserId(targetUserIdRaw);
    if (!targetUserId) {
      throw new BadRequestException('userId không hợp lệ.');
    }
    const currentUserId = this.parseUserId(currentUserIdRaw);

    const [followersRow] = await this.dataSource.query(
      'SELECT COUNT(*) AS `count` FROM `follows` WHERE `following_id` = ?',
      [targetUserId],
    );
    const [followingRow] = await this.dataSource.query(
      'SELECT COUNT(*) AS `count` FROM `follows` WHERE `follower_id` = ?',
      [targetUserId],
    );

    let isFollowing = false;
    if (currentUserId && currentUserId !== targetUserId) {
      const mine: Array<{ follower_id: number }> = await this.dataSource.query(
        'SELECT `follower_id` FROM `follows` WHERE `follower_id` = ? AND `following_id` = ? LIMIT 1',
        [currentUserId, targetUserId],
      );
      isFollowing = mine.length > 0;
    }

    return {
      user_id: String(targetUserId),
      followers_count: Number(followersRow?.count || 0),
      following_count: Number(followingRow?.count || 0),
      is_following: isFollowing,
    };
  }

  async getFollowers(targetUserIdRaw: string, currentUserIdRaw?: string) {
    const targetUserId = this.parseUserId(targetUserIdRaw);
    if (!targetUserId) throw new BadRequestException('userId không hợp lệ.');
    const currentUserId = this.parseUserId(currentUserIdRaw);

    const rows: Array<any> = await this.dataSource.query(
      `SELECT u.id, u.display_name, u.handle, u.avatar_url, u.bio, f.created_at AS followed_at
       FROM follows f
       INNER JOIN users u ON u.id = f.follower_id
       WHERE f.following_id = ?
       ORDER BY f.created_at DESC, f.follower_id DESC`,
      [targetUserId],
    );

    const followingSet = await this.getFollowingSet(currentUserId);
    return {
      success: true,
      data: rows.map((r) => ({
        id: String(r.id),
        display_name: r.display_name,
        handle: r.handle,
        avatar_url: r.avatar_url || null,
        bio: r.bio || '',
        followed_at: r.followed_at,
        is_following: followingSet.has(Number(r.id)),
      })),
    };
  }

  async getFollowing(targetUserIdRaw: string, currentUserIdRaw?: string) {
    const targetUserId = this.parseUserId(targetUserIdRaw);
    if (!targetUserId) throw new BadRequestException('userId không hợp lệ.');
    const currentUserId = this.parseUserId(currentUserIdRaw);

    const rows: Array<any> = await this.dataSource.query(
      `SELECT u.id, u.display_name, u.handle, u.avatar_url, u.bio, f.created_at AS followed_at
       FROM follows f
       INNER JOIN users u ON u.id = f.following_id
       WHERE f.follower_id = ?
       ORDER BY f.created_at DESC, f.following_id DESC`,
      [targetUserId],
    );

    const followingSet = await this.getFollowingSet(currentUserId);
    return {
      success: true,
      data: rows.map((r) => ({
        id: String(r.id),
        display_name: r.display_name,
        handle: r.handle,
        avatar_url: r.avatar_url || null,
        bio: r.bio || '',
        followed_at: r.followed_at,
        is_following: followingSet.has(Number(r.id)),
      })),
    };
  }

  private async getFollowingSet(userId: number | null): Promise<Set<number>> {
    if (!userId) return new Set();
    const rows: Array<{ following_id: number }> = await this.dataSource.query(
      'SELECT `following_id` FROM `follows` WHERE `follower_id` = ?',
      [userId],
    );
    return new Set(rows.map((r) => Number(r.following_id)));
  }
}
