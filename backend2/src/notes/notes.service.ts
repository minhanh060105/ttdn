import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { CreateNoteDto } from './dto/create-note.dto';
import { UpdateNoteDto } from './dto/update-note.dto';

export interface NoteItem {
  id: number;
  author_id: number;
  content: string;
  image_url: string | null;
  created_at: string;
}

@Injectable()
export class NotesService {
  constructor(private readonly dataSource: DataSource) {}

  private mapRow(row: any): NoteItem {
    return {
      id: Number(row.id),
      author_id: Number(row.author_id),
      content: String(row.content || ''),
      image_url: row.image_url ? String(row.image_url) : null,
      created_at: row.created_at
        ? new Date(row.created_at).toISOString()
        : new Date().toISOString(),
    };
  }

  async findAll(authorId?: number, page = 1, pageSize = 20) {
    const hasAuthor = authorId !== undefined && Number.isFinite(authorId);
    const offset = (page - 1) * pageSize;
    const where = hasAuthor ? 'WHERE author_id = ?' : '';
    const params = hasAuthor ? [Number(authorId)] : [];
    const rows = await this.dataSource.query(
      `SELECT id, author_id, content, image_url, created_at FROM notes ${where}
       ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`,
      [...params, pageSize, offset],
    );
    const countRows = await this.dataSource.query(
      `SELECT COUNT(*) AS total FROM notes ${where}`,
      params,
    );
    return {
      items: Array.isArray(rows) ? rows.map((r) => this.mapRow(r)) : [],
      total: Number(countRows?.[0]?.total ?? 0),
      page,
      page_size: pageSize,
    };
  }

  async create(authorId: number, dto: CreateNoteDto): Promise<NoteItem> {
    const uid = Number(authorId);
    const content = String(dto.content || '').trim();
    const imageUrl = dto.image_url ? String(dto.image_url).trim() : null;
    const result: any = await this.dataSource.query(
      `INSERT INTO notes (author_id, content, image_url, created_at)
       VALUES (?, ?, ?, NOW())`,
      [uid, content, imageUrl],
    );

    const insertId = Number(result?.insertId);
    const rows = await this.dataSource.query(
      `SELECT id, author_id, content, image_url, created_at
       FROM notes
       WHERE id = ?
       LIMIT 1`,
      [insertId],
    );

    if (Array.isArray(rows) && rows[0]) {
      return this.mapRow(rows[0]);
    }

    return {
      id: insertId,
      author_id: uid,
      content,
      image_url: imageUrl,
      created_at: new Date().toISOString(),
    };
  }

  async update(id: number, currentUserId: number, dto: UpdateNoteDto): Promise<NoteItem> {
    const rows = await this.dataSource.query(
      'SELECT id, author_id, content, image_url, created_at FROM notes WHERE id = ? LIMIT 1',
      [id],
    );
    const existing = rows?.[0];
    if (!existing) throw new NotFoundException('Không tìm thấy note.');
    if (Number(existing.author_id) !== Number(currentUserId)) {
      throw new ForbiddenException('Bạn không có quyền sửa note này.');
    }
    const content = dto.content === undefined ? String(existing.content || '') : dto.content.trim();
    if (!content) throw new BadRequestException('Nội dung note không được để trống.');
    const imageUrl = dto.image_url === undefined ? existing.image_url : (dto.image_url?.trim() || null);
    await this.dataSource.query(
      'UPDATE notes SET content = ?, image_url = ?, updated_at = NOW() WHERE id = ?',
      [content, imageUrl, id],
    );
    return this.mapRow({ ...existing, content, image_url: imageUrl });
  }

  async remove(
    id: number,
    currentUserId: number,
  ): Promise<{ deleted: boolean; id: number }> {
    const rows = await this.dataSource.query(
      `SELECT id, author_id FROM notes WHERE id = ? LIMIT 1`,
      [Number(id)],
    );
    const existing = Array.isArray(rows) ? rows[0] : null;
    if (!existing) {
      throw new NotFoundException('Không tìm thấy note.');
    }
    if (Number(existing.author_id) !== Number(currentUserId)) {
      throw new ForbiddenException('Bạn không có quyền xóa note này.');
    }

    await this.dataSource.query(`DELETE FROM notes WHERE id = ?`, [Number(id)]);
    return { deleted: true, id: Number(id) };
  }
}
