import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';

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
  constructor(private readonly dataSource: DataSource) {}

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
      'SELECT `id`, `target_type`, `target_id` FROM `reports` WHERE `id` = ? LIMIT 1',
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
    const handleNote = body?.handle_note ? String(body.handle_note).slice(0, 500) : null;
    const handlerId = this.parseId(handlerIdRaw);

    await this.dataSource.query(
      `UPDATE \`reports\`
       SET \`status\` = ?,
           \`action\` = ?,
           \`handle_note\` = ?,
           \`handled_by\` = ?,
           \`handled_at\` = NOW()
       WHERE \`id\` = ?`,
      [status, action, handleNote, handlerId, reportId],
    );

    if (action === 'delete_target') {
      const { target_type: targetType, target_id: targetId } = existing[0];
      const tableMap: Record<string, string> = {
        post: 'posts',
        comment: 'comments',
        note: 'notes',
      };
      const table = tableMap[targetType];
      if (table) {
        try {
          await this.dataSource.query(
            `UPDATE \`${table}\` SET \`deleted_at\` = NOW() WHERE \`id\` = ?`,
            [targetId],
          );
        } catch (_) {
          // Bỏ qua nếu bảng mục tiêu chưa có cột deleted_at
        }
      }
    }

    return {
      success: true,
      message: 'Đã cập nhật xử lý báo cáo vi phạm.',
    };
  }
}
