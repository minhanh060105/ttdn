import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { CreateNoteDto } from './dto/create-note.dto';

export interface NoteItem {
  id: number;
  author_id: number;
  content: string;
  image_url: string | null;
  source_post: {
    id: number | null;
    title: string;
    slug: string;
    author_name: string;
  } | null;
  created_at: string;
}

@Injectable()
export class NotesService {
  constructor(private readonly dataSource: DataSource) {}

  private parseSourcePost(raw: unknown): NoteItem['source_post'] {
    if (!raw) return null;
    if (typeof raw === 'object') {
      const sp = raw as Record<string, any>;
      return {
        id: sp.id ?? null,
        title: String(sp.title || ''),
        slug: String(sp.slug || ''),
        author_name: String(sp.author_name || ''),
      };
    }
    if (typeof raw === 'string') {
      try {
        return this.parseSourcePost(JSON.parse(raw));
      } catch (_) {
        return null;
      }
    }
    return null;
  }

  private mapRow(row: any): NoteItem {
    return {
      id: Number(row.id),
      author_id: Number(row.author_id),
      content: String(row.content || ''),
      image_url: row.image_url ? String(row.image_url) : null,
      source_post: this.parseSourcePost(row.source_post_json ?? row.source_post),
      created_at: row.created_at
        ? new Date(row.created_at).toISOString()
        : new Date().toISOString(),
    };
  }

  async findAll(authorId?: number): Promise<NoteItem[]> {
    const hasAuthor = authorId !== undefined && Number.isFinite(authorId);
    const rows = hasAuthor
      ? await this.dataSource.query(
          `SELECT id, author_id, content, image_url, source_post_json, created_at
           FROM notes
           WHERE author_id = ?
           ORDER BY created_at DESC, id DESC`,
          [Number(authorId)],
        )
      : await this.dataSource.query(
          `SELECT id, author_id, content, image_url, source_post_json, created_at
           FROM notes
           ORDER BY created_at DESC, id DESC`,
        );

    return Array.isArray(rows) ? rows.map((r) => this.mapRow(r)) : [];
  }

  async create(authorId: number, dto: CreateNoteDto): Promise<NoteItem> {
    const uid = Number(authorId);
    const content = String(dto.content || '').trim();
    const imageUrl = dto.image_url ? String(dto.image_url).trim() : null;
    const sourcePost: NoteItem['source_post'] = dto.source_post
      ? {
          id: dto.source_post.id ?? null,
          title: String(dto.source_post.title || ''),
          slug: String(dto.source_post.slug || ''),
          author_name: String(dto.source_post.author_name || ''),
        }
      : null;

    const result: any = await this.dataSource.query(
      `INSERT INTO notes (author_id, content, image_url, source_post_json, created_at)
       VALUES (?, ?, ?, ?, NOW())`,
      [
        uid,
        content,
        imageUrl,
        sourcePost ? JSON.stringify(sourcePost) : null,
      ],
    );

    const insertId = Number(result?.insertId);
    const rows = await this.dataSource.query(
      `SELECT id, author_id, content, image_url, source_post_json, created_at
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
      source_post: sourcePost,
      created_at: new Date().toISOString(),
    };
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
