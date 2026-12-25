import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { NotificationsService } from '../notifications/notifications.service';

export type ReportTargetType = 'post' | 'comment' | 'note';

export interface CreateReportPayload {
  target_type: ReportTargetType;
  target_id?: number | string | null;
  post_id?: number | string | null;
  comment_id?: number | string | null;
  note_id?: number | string | null;
  reason: string;
}

@Injectable()
export class ReportsService {
  constructor(private readonly dataSource: DataSource, private readonly notifications: NotificationsService) {}

  private parseId(value?: number | string | null): number | null {
    if (value == null || value === '') return null;
    const num = Number(value);
    return Number.isFinite(num) && num > 0 ? num : null;
  }

  private resolveTarget(body: CreateReportPayload): {
    targetType: ReportTargetType;
    targetId: number;
  } {
    const targetType = body?.target_type;
    if (!['post', 'comment', 'note'].includes(targetType)) {
      throw new BadRequestException('target_type phải là post, comment hoặc note.');
    }

    const explicitId = this.parseId(body?.target_id);
    const byTypeId =
      targetType === 'post'
        ? this.parseId(body?.post_id)
        : targetType === 'comment'
          ? this.parseId(body?.comment_id)
          : this.parseId(body?.note_id);

    const targetId = explicitId ?? byTypeId;
    if (!targetId) {
      throw new BadRequestException('Thiếu target_id hợp lệ.');
    }

    return { targetType, targetId };
  }

  private async getTableColumns(tableName: string): Promise<Set<string>> {
    const rows: Array<{ COLUMN_NAME: string }> = await this.dataSource.query(
      `SELECT COLUMN_NAME
       FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`,
      [tableName],
    );
    return new Set(rows.map((r) => String(r.COLUMN_NAME).toLowerCase()));
  }

  private async resolveOffenderId(
    targetType: string,
    targetId: number,
  ): Promise<number | null> {
    try {
      if (targetType === 'post') {
        const cols = await this.getTableColumns('posts');
        const authorCol = cols.has('author_id')
          ? 'author_id'
          : cols.has('user_id')
            ? 'user_id'
            : null;
        if (!authorCol) return null;
        const rows: Array<any> = await this.dataSource.query(
          `SELECT \`${authorCol}\` AS owner_id FROM \`posts\` WHERE \`id\` = ? LIMIT 1`,
          [targetId],
        );
        return this.parseId(rows?.[0]?.owner_id);
      }

      if (targetType === 'comment') {
        const cols = await this.getTableColumns('comments');
        const authorCol = cols.has('user_id')
          ? 'user_id'
          : cols.has('author_id')
            ? 'author_id'
            : null;
        if (!authorCol) return null;
        const rows: Array<any> = await this.dataSource.query(
          `SELECT \`${authorCol}\` AS owner_id FROM \`comments\` WHERE \`id\` = ? LIMIT 1`,
          [targetId],
        );
        return this.parseId(rows?.[0]?.owner_id);
      }

      if (targetType === 'note') {
        const cols = await this.getTableColumns('notes');
        const authorCol = cols.has('user_id')
          ? 'user_id'
          : cols.has('author_id')
            ? 'author_id'
            : null;
        if (!authorCol) return null;
        const rows: Array<any> = await this.dataSource.query(
          `SELECT \`${authorCol}\` AS owner_id FROM \`notes\` WHERE \`id\` = ? LIMIT 1`,
          [targetId],
        );
        return this.parseId(rows?.[0]?.owner_id);
      }
    } catch (_) {
      return null;
    }
    return null;
  }

  private async softDeleteTarget(targetType: string, targetId: number): Promise<boolean> {
    const tableMap: Record<string, string> = {
      post: 'posts',
      comment: 'comments',
      note: 'notes',
    };
    const table = tableMap[targetType];
    if (!table) return false;

    try {
      const cols = await this.getTableColumns(table);
      if (cols.has('deleted_at')) {
        await this.dataSource.query(
          `UPDATE \`${table}\` SET \`deleted_at\` = NOW() WHERE \`id\` = ?`,
          [targetId],
        );
        return true;
      }
      if (cols.has('is_deleted')) {
        await this.dataSource.query(
          `UPDATE \`${table}\` SET \`is_deleted\` = 1 WHERE \`id\` = ?`,
          [targetId],
        );
        return true;
      }
      if (cols.has('status')) {
        await this.dataSource.query(
          `UPDATE \`${table}\` SET \`status\` = 'deleted' WHERE \`id\` = ?`,
          [targetId],
        );
        return true;
      }
    } catch (_) {
      return false;
    }
    return false;
  }

  private async ensureWarningsTable(): Promise<void> {
    await this.dataSource.query(`
      CREATE TABLE IF NOT EXISTS \`user_warnings\` (
        \`id\` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        \`user_id\` BIGINT UNSIGNED NOT NULL,
        \`report_id\` BIGINT UNSIGNED NULL,
        \`target_type\` VARCHAR(20) NOT NULL,
        \`target_id\` BIGINT UNSIGNED NOT NULL,
        \`reason\` VARCHAR(500) NOT NULL,
        \`issued_by\` BIGINT UNSIGNED NULL,
        \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (\`id\`),
        INDEX \`idx_user_warnings_user\` (\`user_id\`)
      )
    `);
  }

  private async issueWarning(params: {
    userId: number | null;
    reportId: number;
    targetType: string;
    targetId: number;
    reason: string;
    issuedBy: number | null;
  }): Promise<boolean> {
    if (!params.userId) return false;
    try {
      await this.ensureWarningsTable();
      await this.dataSource.query(
        `INSERT INTO \`user_warnings\`
          (\`user_id\`, \`report_id\`, \`target_type\`, \`target_id\`, \`reason\`, \`issued_by\`, \`created_at\`)
         VALUES (?, ?, ?, ?, ?, ?, NOW())`,
        [
          params.userId,
          params.reportId,
          params.targetType,
          params.targetId,
          params.reason.slice(0, 500),
          params.issuedBy,
        ],
      );
      return true;
    } catch (_) {
      return false;
    }
  }

  private async banUser(userId: number | null, reason: string): Promise<boolean> {
    if (!userId) return false;
    try {
      const cols = await this.getTableColumns('users');
      const sets: string[] = [];
      const values: any[] = [];

      if (cols.has('is_active')) {
        sets.push('`is_active` = 0');
      }
      if (cols.has('status')) {
        sets.push("`status` = 'banned'");
      }
      if (cols.has('ban_reason')) {
        sets.push('`ban_reason` = ?');
        values.push(reason.slice(0, 500));
      }
      if (cols.has('banned_at')) {
        sets.push('`banned_at` = NOW()');
      }

      if (!sets.length) return false;
      values.push(userId);
      await this.dataSource.query(
        `UPDATE \`users\` SET ${sets.join(', ')} WHERE \`id\` = ?`,
        values,
      );
      return true;
    } catch (_) {
      return false;
    }
  }

  async createReport(reporterIdRaw: number | string | null, body: CreateReportPayload) {
    const reporterId = this.parseId(reporterIdRaw);
    if (!reporterId) {
      throw new ForbiddenException('Vui lòng đăng nhập để gửi báo cáo vi phạm.');
    }

    const reason = (body?.reason || '').trim();
    if (!reason) {
      throw new BadRequestException('Vui lòng nhập lý do báo cáo.');
    }

    const { targetType, targetId } = this.resolveTarget(body);

    const rawResult: any = await this.dataSource.query(
      `INSERT INTO \`reports\`
        (\`reporter_id\`, \`target_type\`, \`target_id\`, \`reason\`, \`status\`, \`created_at\`)
       VALUES (?, ?, ?, ?, 'pending', NOW())`,
      [reporterId, targetType, targetId, reason.slice(0, 500)],
    );

    const header = Array.isArray(rawResult) ? rawResult[0] : rawResult;
    const insertedId = header?.insertId ?? null;

    return {
      success: true,
      message: 'Đã gửi báo cáo vi phạm tới quản trị viên.',
      data: {
        id: insertedId,
        reporter_id: reporterId,
        target_type: targetType,
        target_id: targetId,
        reason: reason.slice(0, 500),
        status: 'pending',
      },
    };
  }

  async listReports(status?: string) {
    const params: any[] = [];
    let whereSql = '';
    if (status && ['pending', 'reviewed', 'resolved', 'dismissed'].includes(status)) {
      whereSql = 'WHERE r.`status` = ?';
      params.push(status);
    }

    const rows: Array<any> = await this.dataSource.query(
      `SELECT
        r.id,
        r.reporter_id,
        u.display_name AS reporter_name,
        u.handle AS reporter_handle,
        r.target_type,
        r.target_id,
        r.reason,
        r.status,
        r.action,
        r.handle_note,
        r.handled_by,
        r.handled_at,
        r.created_at,
        CASE
          WHEN r.target_type = 'post' THEN p.id
          WHEN r.target_type = 'comment' THEN c.post_id
          ELSE NULL
        END AS target_post_id,
        CASE
          WHEN r.target_type = 'post' THEN p.slug
          WHEN r.target_type = 'comment' THEN cp.slug
          ELSE NULL
        END AS target_slug,
        CASE
          WHEN r.target_type = 'post' THEN p.title
          WHEN r.target_type = 'comment' THEN cp.title
          ELSE NULL
        END AS target_post_title,
        CASE
          WHEN r.target_type = 'post' THEN p.title
          WHEN r.target_type = 'comment' THEN c.content
          ELSE NULL
        END AS target_content,
        CASE
          WHEN r.target_type = 'comment' THEN cu.display_name
          ELSE NULL
        END AS target_author_name
       FROM \`reports\` r
       LEFT JOIN \`users\` u ON u.id = r.reporter_id
       LEFT JOIN \`posts\` p ON r.target_type = 'post' AND p.id = r.target_id
       LEFT JOIN \`comments\` c ON r.target_type = 'comment' AND c.id = r.target_id
       LEFT JOIN \`users\` cu ON cu.id = c.user_id
       LEFT JOIN \`posts\` cp ON cp.id = c.post_id
       ${whereSql}
       ORDER BY r.created_at DESC, r.id DESC`,
      params,
    );

    return { success: true, data: rows };
  }

  async handleReport(
    reportIdRaw: string,
    handlerIdRaw: number | string | null,
    body: {
      status?: 'reviewed' | 'resolved' | 'dismissed';
      action?: string | null;
      handle_note?: string | null;
    },
  ) {
    const reportId = this.parseId(reportIdRaw);
    if (!reportId) throw new BadRequestException('reportId không hợp lệ.');

    const existing: Array<any> = await this.dataSource.query(
      'SELECT `id`, `reporter_id`, `target_type`, `target_id`, `reason` FROM `reports` WHERE `id` = ? LIMIT 1',
      [reportId],
    );
    if (!existing.length) {
      throw new NotFoundException('Không tìm thấy báo cáo vi phạm.');
    }

    const status = body?.status || 'resolved';
    if (!['reviewed', 'resolved', 'dismissed'].includes(status)) {
      throw new BadRequestException('Trạng thái xử lý không hợp lệ.');
    }

    const action = body?.action ? String(body.action).slice(0, 30) : null;
    const handleNote = body?.handle_note ? String(body.handle_note).slice(0, 500) : '';
    const handlerId = this.parseId(handlerIdRaw);

    await this.dataSource.query(
      `UPDATE \`reports\`
       SET \`status\` = ?,
           \`action\` = ?,
           \`handle_note\` = ?,
           \`handled_by\` = ?,
           \`handled_at\` = NOW()
       WHERE \`id\` = ?`,
      [status, action, handleNote || null, handlerId, reportId],
    );

    const { target_type: targetType, target_id: targetId, reason } = existing[0];
    const offenderId = await this.resolveOffenderId(targetType, Number(targetId));
    const noteOrReason = handleNote || reason || 'Vi phạm tiêu chuẩn cộng đồng';

    let deletedTarget = false;
    let warnedUser = false;
    let bannedUser = false;

    if (action === 'delete_target' || action === 'delete_content') {
      deletedTarget = await this.softDeleteTarget(targetType, Number(targetId));
    } else if (action === 'warn') {
      warnedUser = await this.issueWarning({
        userId: offenderId,
        reportId,
        targetType,
        targetId: Number(targetId),
        reason: noteOrReason,
        issuedBy: handlerId,
      });
    } else if (action === 'ban_user') {
      bannedUser = await this.banUser(offenderId, noteOrReason);
    }

    if (status !== 'reviewed') {
      await this.notifications.create({
        userId: Number(existing[0].reporter_id),
        actorId: handlerId,
        type: 'report_handled',
        message: `Your report was ${status}${handleNote ? `: ${handleNote}` : ''}`,
        targetUrl: `reports/${reportId}`,
      });
    }
    if (status === 'resolved' && action && offenderId) {
      const slugRows = targetType === 'post'
        ? await this.dataSource.query('SELECT slug, title FROM posts WHERE id = ? LIMIT 1', [Number(targetId)])
        : [];
      const target = slugRows?.[0];
      await this.notifications.create({
        userId: offenderId,
        actorId: handlerId,
        type: 'moderation_action',
        message: `Moderation action for “${target?.title || target?.slug || `${targetType} #${targetId}`}”: ${action}${handleNote ? ` — ${handleNote}` : ''}`,
        targetUrl: target?.slug ? `post/${encodeURIComponent(String(target.slug))}?reportId=${reportId}` : `reports/${reportId}`,
      });
    }

    return {
      success: true,
      message: 'Đã cập nhật xử lý báo cáo vi phạm.',
      data: {
        report_id: reportId,
        status,
        action,
        offender_id: offenderId,
        deleted_target: deletedTarget,
        warned_user: warnedUser,
        banned_user: bannedUser,
      },
    };
  }
}
