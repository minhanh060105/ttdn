import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Post } from '../entities/post.entity';
import { PublicationsService } from '../publications/publications.service';

interface Actor {
  userId: number | null;
  role: string;
}

@Injectable()
export class PostsService {
  private viewColumnCache: 'views_count' | 'view_count' | null = null;

  constructor(
    @InjectRepository(Post)
    private readonly postRepo: Repository<Post>,
    private readonly dataSource: DataSource,
    private readonly publicationsService: PublicationsService,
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

  private normalizeLang(lang?: string): string | null {
    const code = String(lang || '')
      .trim()
      .toLowerCase()
      .slice(0, 2);
    return /^[a-z]{2}$/.test(code) ? code : null;
  }

  private async resolveLanguageIdByCode(code: string): Promise<number | null> {
    const rows: Array<{ id?: number | string }> = await this.dataSource
      .query('SELECT id FROM languages WHERE LOWER(code) = ? LIMIT 1', [code])
      .catch(() => []);
    const id = Number(rows?.[0]?.id);
    if (Number.isFinite(id) && id > 0) return id;
    if (code === 'en') return 2;
    if (code === 'vi') return 1;
    return null;
  }

  private async resolveViewColumn(): Promise<'views_count' | 'view_count' | null> {
    if (this.viewColumnCache) return this.viewColumnCache;

    const cols: Array<{ Field?: string }> = await this.dataSource
      .query('SHOW COLUMNS FROM `posts`')
      .catch(() => []);
    const names = new Set(cols.map((c) => String(c.Field || '').toLowerCase()));

    if (names.has('views_count')) {
      this.viewColumnCache = 'views_count';
    } else if (names.has('view_count')) {
      this.viewColumnCache = 'view_count';
    }
    return this.viewColumnCache;
  }

  async incrementView(id: number) {
    if (!id || !Number.isFinite(id)) {
      throw new BadRequestException('ID bài viết không hợp lệ.');
    }

    const post = await this.postRepo.findOne({ where: { id: String(id) } });
    if (!post) {
      throw new NotFoundException('Không tìm thấy bài viết.');
    }

    const col = await this.resolveViewColumn();
    if (!col) {
      throw new BadRequestException(
        'Bảng posts chưa có cột views_count hoặc view_count.',
      );
    }

    await this.dataSource.query(
      `UPDATE \`posts\` SET \`${col}\` = COALESCE(\`${col}\`, 0) + 1 WHERE \`id\` = ?`,
      [id],
    );

    const rows: Array<{ views_val?: number | string }> = await this.dataSource.query(
      `SELECT \`id\`, \`${col}\` AS views_val FROM \`posts\` WHERE \`id\` = ? LIMIT 1`,
      [id],
    );
    const viewsCount = Number(rows?.[0]?.views_val ?? 0) || 0;

    return {
      success: true,
      id: String(id),
      views_count: viewsCount,
      view_count: viewsCount,
    };
  }

  private diversifyByAuthor<T extends { author_id?: string | number }>(items: T[]): T[] {
    const pool = [...items];
    const result: T[] = [];
    let lastAuthorId: string | null = null;

    while (pool.length > 0) {
      const idx = pool.findIndex((item) => String(item.author_id || '') !== lastAuthorId);
      const chosen = idx >= 0 ? pool.splice(idx, 1)[0] : pool.shift()!;
      result.push(chosen);
      lastAuthorId = String(chosen.author_id || '');
    }
    return result;
  }

  private async attachAuthors<T extends { author_id?: string | number }>(items: T[]) {
    const authorIds = Array.from(
      new Set(items.map((p) => String(p.author_id)).filter(Boolean)),
    );

    let authorMap = new Map<
      string,
      { id: string; display_name: string; handle: string; avatar_url: string | null }
    >();

    if (authorIds.length > 0) {
      const placeholders = authorIds.map(() => '?').join(',');
      const users: Array<{
        id: string | number;
        display_name: string;
        handle: string;
        avatar_url: string | null;
      }> = await this.dataSource
        .query(
          `SELECT id, display_name, handle, avatar_url FROM users WHERE id IN (${placeholders})`,
          authorIds,
        )
        .catch(() => []);

      authorMap = new Map(
        users.map((u) => [String(u.id), { ...u, id: String(u.id) }]),
      );
    }

    return items.map((p) => ({
      ...p,
      author: authorMap.get(String(p.author_id)) || null,
    }));
  }

  private async attachTags<T extends { id?: string | number }>(items: T[]) {
    const postIds = Array.from(
      new Set(items.map((p) => String(p.id)).filter(Boolean)),
    );

    const tagsMap = new Map<
      string,
      Array<{ id: number; name: string; slug: string }>
    >();

    if (postIds.length > 0) {
      const placeholders = postIds.map(() => '?').join(',');
      const rows: Array<{
        post_id: string | number;
        tag_id: number;
        name: string;
        slug: string;
      }> = await this.dataSource
        .query(
          `SELECT pt.post_id, t.id AS tag_id, t.name, t.slug
           FROM post_tags pt
           INNER JOIN tags t ON t.id = pt.tag_id
           WHERE pt.post_id IN (${placeholders})
           ORDER BY t.id ASC`,
          postIds,
        )
        .catch(() => []);

      for (const r of rows) {
        const key = String(r.post_id);
        if (!tagsMap.has(key)) tagsMap.set(key, []);
        tagsMap.get(key)!.push({
          id: Number(r.tag_id),
          name: r.name,
          slug: r.slug,
        });
      }
    }

    return items.map((p) => ({
      ...p,
      tags: tagsMap.get(String(p.id)) || [],
    }));
  }

  private async attachUserReactionsAndStatsShape<
    T extends {
      id?: string | number;
      views_count?: number | string;
      view_count?: number | string;
      reactions_count?: number | string;
      comments_count?: number | string;
    },
  >(items: T[], actorUserId?: number | null) {
    const postIds = Array.from(
      new Set(items.map((p) => String(p.id)).filter(Boolean)),
    );
    const userRxMap = new Map<string, string>();

    if (actorUserId && postIds.length > 0) {
      const placeholders = postIds.map(() => '?').join(',');
      const userRxRows: Array<{ target_id: string | number; type: string }> =
        await this.dataSource
          .query(
            `SELECT target_id, type
             FROM reactions
             WHERE target_type = 'post' AND user_id = ? AND target_id IN (${placeholders})`,
            [actorUserId, ...postIds],
          )
          .catch(() => []);

      for (const r of userRxRows) {
        userRxMap.set(String(r.target_id), String(r.type));
      }
    }

    return items.map((p) => {
      const idKey = String(p.id ?? '');
      const viewsCount = Number(p.views_count ?? p.view_count ?? 0) || 0;
      const reactionsCount = Number(p.reactions_count ?? 0) || 0;
      const commentsCount = Number(p.comments_count ?? 0) || 0;
      const userReaction = userRxMap.get(idKey) || null;

      return {
        ...p,
        views_count: viewsCount,
        reactions_count: reactionsCount,
        comments_count: commentsCount,
        stats: {
          views_count: viewsCount,
          reactions_count: reactionsCount,
          comments_count: commentsCount,
          user_reaction: userReaction,
        },
      };
    });
  }

  private async attachStats<
    T extends {
      id?: string | number;
      views_count?: number | string;
      view_count?: number | string;
      reactions_count?: number | string;
      comments_count?: number | string;
    },
  >(items: T[], actorUserId?: number | null) {
    const postIds = Array.from(
      new Set(items.map((p) => String(p.id)).filter(Boolean)),
    );

    const rxMap = new Map<string, number>();
    const cmtMap = new Map<string, number>();
    const userRxMap = new Map<string, string>();

    if (postIds.length > 0) {
      const placeholders = postIds.map(() => '?').join(',');

      const [rxRows, cmtRows, userRxRows] = await Promise.all([
        this.dataSource
          .query(
            `SELECT target_id, COUNT(*) AS cnt
             FROM reactions
             WHERE target_type = 'post' AND target_id IN (${placeholders})
             GROUP BY target_id`,
            postIds,
          )
          .catch(() => []),
        this.dataSource
          .query(
            `SELECT post_id, COUNT(*) AS cnt
             FROM comments
             WHERE post_id IN (${placeholders})
             GROUP BY post_id`,
            postIds,
          )
          .catch(() => []),
        actorUserId
          ? this.dataSource
              .query(
                `SELECT target_id, type
                 FROM reactions
                 WHERE target_type = 'post' AND user_id = ? AND target_id IN (${placeholders})`,
                [actorUserId, ...postIds],
              )
              .catch(() => [])
          : Promise.resolve([]),
      ]);

      for (const r of rxRows as Array<{ target_id: string | number; cnt: number | string }>) {
        rxMap.set(String(r.target_id), Number(r.cnt || 0));
      }
      for (const r of cmtRows as Array<{ post_id: string | number; cnt: number | string }>) {
        cmtMap.set(String(r.post_id), Number(r.cnt || 0));
      }
      for (const r of userRxRows as Array<{ target_id: string | number; type: string }>) {
        userRxMap.set(String(r.target_id), String(r.type));
      }
    }

    return items.map((p) => {
      const idKey = String(p.id ?? '');
      const viewsCount = Number(p.views_count ?? p.view_count ?? 0) || 0;
      const reactionsCount = rxMap.has(idKey)
        ? rxMap.get(idKey)!
        : Number(p.reactions_count ?? 0) || 0;
      const commentsCount = cmtMap.has(idKey)
        ? cmtMap.get(idKey)!
        : Number(p.comments_count ?? 0) || 0;
      const userReaction = userRxMap.get(idKey) || null;

      return {
        ...p,
        views_count: viewsCount,
        reactions_count: reactionsCount,
        comments_count: commentsCount,
        stats: {
          views_count: viewsCount,
          reactions_count: reactionsCount,
          comments_count: commentsCount,
          user_reaction: userReaction,
        },
      };
    });
  }

  private async syncPostTags(
    postId: string | number,
    rawTagIds?: unknown,
    rawTags?: unknown,
  ) {
    if (rawTagIds === undefined && rawTags === undefined) return;

    const idsFromInput = Array.isArray(rawTagIds)
      ? rawTagIds
          .map((v) => Number(v))
          .filter((n) => Number.isInteger(n) && n > 0)
      : [];

    let resolvedIds = Array.from(new Set(idsFromInput));

    if (resolvedIds.length === 0 && Array.isArray(rawTags) && rawTags.length > 0) {
      const slugs = rawTags
        .map((t) =>
          typeof t === 'string'
            ? t.trim().replace(/^#+/, '').toLowerCase()
            : String(
                (t as { slug?: string; name?: string })?.slug ||
                  (t as { name?: string })?.name ||
                  '',
              )
                .trim()
                .replace(/^#+/, '')
                .toLowerCase(),
        )
        .filter(Boolean);

      if (slugs.length > 0) {
        const placeholders = slugs.map(() => '?').join(',');
        const rows: Array<{ id: number }> = await this.dataSource
          .query(
            `SELECT id FROM tags WHERE slug IN (${placeholders}) OR LOWER(name) IN (${placeholders})`,
            [...slugs, ...slugs],
          )
          .catch(() => []);
        resolvedIds = Array.from(new Set(rows.map((r) => Number(r.id))));
      }
    }

    await this.dataSource.query('DELETE FROM `post_tags` WHERE `post_id` = ?', [
      postId,
    ]);

    if (resolvedIds.length > 0) {
      const placeholders = resolvedIds.map(() => '?').join(',');
      const validRows: Array<{ id: number }> = await this.dataSource
        .query(
          `SELECT id FROM tags WHERE id IN (${placeholders})`,
          resolvedIds,
        )
        .catch(() => []);

      for (const row of validRows) {
        await this.dataSource.query(
          'INSERT IGNORE INTO `post_tags` (`post_id`, `tag_id`) VALUES (?, ?)',
          [postId, Number(row.id)],
        );
      }
    }
  }

  async getRecommendedPosts(options: {
    categoryIds?: number[];
    limit?: number;
    q?: string;
    lang?: string;
    strictLang?: boolean;
    actorUserId?: number | null;
  }) {
    const cleanIds = Array.from(
      new Set(
        (options.categoryIds || [])
          .map((n) => Number(n))
          .filter((n) => Number.isFinite(n) && n > 0),
      ),
    );
    const limit = Math.min(Math.max(Number(options.limit) || 12, 1), 30);

    const feedRes = await this.findFeed(
      options.actorUserId ?? null,
      'for_you',
      options.q,
      [],
      options.lang,
      Boolean(options.strictLang),
      cleanIds,
    );

    const list = Array.isArray(feedRes.data) ? feedRes.data.slice(0, limit) : [];
    return {
      success: true,
      categoryIds: cleanIds,
      data: list,
    };
  }

  async getTrendingPosts(options: {
    lang?: string;
    strictLang?: boolean;
    categoryIds?: number[];
    limit?: number;
    actorUserId?: number | null;
  }) {
    const strictLang = options.strictLang !== false;
    const langCode = strictLang ? this.normalizeLang(options.lang) : null;
    const langId = langCode ? await this.resolveLanguageIdByCode(langCode) : null;
    const limit = Math.min(Math.max(Number(options.limit) || 50, 1), 100);
    const cleanCatIds = Array.from(
      new Set(
        (options.categoryIds || [])
          .map((n) => Number(n))
          .filter((n) => Number.isFinite(n) && n > 0),
      ),
    );

    const qb = this.postRepo
      .createQueryBuilder('p')
      .where('p.status = :status', { status: 'published' })
      .orderBy('p.views_count', 'DESC')
      .addOrderBy('p.published_at', 'DESC')
      .addOrderBy('p.id', 'DESC')
      .limit(limit);

    if (langCode) {
      if (langId != null) {
        qb.andWhere(
          "(LOWER(COALESCE(p.original_language, '')) = :langCode OR p.language_id = :langId)",
          { langCode, langId },
        );
      } else {
        qb.andWhere("LOWER(COALESCE(p.original_language, '')) = :langCode", {
          langCode,
        });
      }
    }

    if (cleanCatIds.length > 0) {
      qb.andWhere('p.category_id IN (:...catIds)', { catIds: cleanCatIds });
    }

    const items = await qb.getMany();
    const withAuthors = await this.attachAuthors(items);
    const withTags = await this.attachTags(withAuthors);
    const enriched = await this.attachStats(withTags, options.actorUserId ?? null);

    return {
      success: true,
      lang: langCode,
      strict_lang: Boolean(langCode),
      data: enriched,
    };
  }

  async findFeed(
    actorUserId: number | null,
    mode: 'for_you' | 'following' | 'latest' = 'for_you',
    q?: string,
    seenIds: string[] = [],
    lang?: string,
    strictLang = false,
    categoryIds: number[] = [],
  ) {
    const seenSet = new Set(seenIds.map(String));
    const preferredSet = new Set(
      categoryIds
        .map((n) => Number(n))
        .filter((n) => Number.isFinite(n) && n > 0),
    );
    const followerId = actorUserId || 0;
    const langCode = strictLang ? this.normalizeLang(lang) : null;
    const langId = langCode ? await this.resolveLanguageIdByCode(langCode) : null;

    const whereParts = ["p.status = 'published'"];
    const params: Array<string | number> = [followerId];

    if (langCode) {
      if (langId != null) {
        whereParts.push(
          "(LOWER(COALESCE(p.original_language, '')) = ? OR p.language_id = ?)",
        );
        params.push(langCode, langId);
      } else {
        whereParts.push("LOWER(COALESCE(p.original_language, '')) = ?");
        params.push(langCode);
      }
    }

    const rows: Array<any> = await this.dataSource
      .query(
        `SELECT p.*,
          COALESCE(r.rx_count, 0) AS reactions_count,
          COALESCE(c.cmt_count, 0) AS comments_count,
          CASE WHEN f.following_id IS NOT NULL THEN 1 ELSE 0 END AS is_following
         FROM posts p
         LEFT JOIN (
           SELECT target_id, COUNT(*) AS rx_count
           FROM reactions WHERE target_type = 'post'
           GROUP BY target_id
         ) r ON r.target_id = p.id
         LEFT JOIN (
           SELECT post_id, COUNT(*) AS cmt_count
           FROM comments
           GROUP BY post_id
         ) c ON c.post_id = p.id
         LEFT JOIN follows f
           ON f.following_id = p.author_id AND f.follower_id = ?
         WHERE ${whereParts.join(' AND ')}`,
        params,
      )
      .catch(() => []);

    if (!rows.length && !langCode) {
      return this.findPublished(q, lang, strictLang, actorUserId);
    }

    let filtered = rows;
    if (q && q.trim()) {
      const kw = q.trim().toLowerCase();
      filtered = filtered.filter(
        (p) =>
          String(p.title || '').toLowerCase().includes(kw) ||
          String(p.content || '').toLowerCase().includes(kw),
      );
    }

    if (mode === 'following') {
      filtered = filtered.filter((p) => Number(p.is_following) === 1);
    }

    const now = Date.now();
    const scored = filtered
      .map((p) => {
        const ageHours = Math.max(
          1,
          (now - new Date(p.published_at || p.created_at || now).getTime()) / 3600000,
        );
        const recencyScore = 50 / Math.pow(ageHours + 2, 0.8);
        const engagement =
          Number(p.views_count || 0) * 0.4 +
          Number(p.reactions_count || 0) * 3 +
          Number(p.comments_count || 0) * 5;
        const followBonus = actorUserId && Number(p.is_following) === 1 ? 40 : 0;
        const isPreferred =
          p.category_id != null && preferredSet.has(Number(p.category_id));
        const interestBonus = isPreferred ? 80 : 0;
        const seenPenalty = seenSet.has(String(p.id)) ? -40 : 0;
        const jitter = Math.random() * 15;

        const score =
          mode === 'latest'
            ? -ageHours + followBonus + interestBonus + seenPenalty
            : engagement + recencyScore + followBonus + interestBonus + seenPenalty + jitter;

        return { ...p, is_preferred: isPreferred ? 1 : 0, _score: score };
      })
      .sort((a, b) => b._score - a._score);

    const diversified = mode === 'latest' ? scored : this.diversifyByAuthor(scored);
    const withAuthors = await this.attachAuthors(diversified);
    const withTags = await this.attachTags(withAuthors);
    const enriched = await this.attachUserReactionsAndStatsShape(withTags, actorUserId);

    return {
      success: true,
      mode,
      lang: langCode,
      strict_lang: Boolean(langCode),
      personalized: Boolean(actorUserId || preferredSet.size > 0),
      preferred_category_ids: Array.from(preferredSet),
      data: enriched,
    };
  }

  private async resolvePublicationId(
    authorId: number,
    requestedPublicationId?: number | string | null,
    allowNull = false,
  ): Promise<string | null> {
    if (
      requestedPublicationId === null ||
      (typeof requestedPublicationId === 'string' &&
        requestedPublicationId.trim() === '')
    ) {
      if (allowNull) return null;
      const defaultPub =
        await this.publicationsService.getOrCreateDefaultPublication(authorId);
      return String(defaultPub.id);
    }

    if (requestedPublicationId !== undefined) {
      const pubId = Number(requestedPublicationId);
      if (!Number.isFinite(pubId) || pubId <= 0) {
        throw new BadRequestException('publication_id không hợp lệ.');
      }
      const found: Array<{ id: string | number; owner_id?: string | number }> =
        await this.dataSource
          .query(
            'SELECT id, owner_id FROM publications WHERE id = ? LIMIT 1',
            [pubId],
          )
          .catch(() => []);
      if (!found?.[0]?.id) {
        throw new NotFoundException('Không tìm thấy kênh xuất bản.');
      }
      return String(found[0].id);
    }

    const defaultPub =
      await this.publicationsService.getOrCreateDefaultPublication(authorId);
    return String(defaultPub.id);
  }

  private async resolveLanguageCode(languageId: number): Promise<string> {
    const rows: Array<{ code?: string }> = await this.dataSource
      .query('SELECT code FROM languages WHERE id = ? LIMIT 1', [languageId])
      .catch(() => []);
    const code = rows?.[0]?.code;
    if (code) return String(code).toLowerCase();
    return languageId === 2 ? 'en' : 'vi';
  }

  async findPublished(
    q?: string,
    lang?: string,
    strictLang = false,
    actorUserId?: number | null,
  ) {
    const qb = this.postRepo
      .createQueryBuilder('p')
      .where('p.status = :status', { status: 'published' })
      .orderBy('p.published_at', 'DESC')
      .addOrderBy('p.id', 'DESC');

    const langCode = strictLang ? this.normalizeLang(lang) : null;
    if (langCode) {
      const langId = await this.resolveLanguageIdByCode(langCode);
      if (langId != null) {
        qb.andWhere(
          "(LOWER(COALESCE(p.original_language, '')) = :langCode OR p.language_id = :langId)",
          { langCode, langId },
        );
      } else {
        qb.andWhere("LOWER(COALESCE(p.original_language, '')) = :langCode", { langCode });
      }
    }

    if (q && q.trim()) {
      const kw = `%${q.trim().toLowerCase()}%`;
      qb.andWhere('(LOWER(p.title) LIKE :kw OR LOWER(p.content) LIKE :kw)', { kw });
    }

    const items = await qb.getMany();
    const withAuthors = await this.attachAuthors(items);
    const withTags = await this.attachTags(withAuthors);
    const enriched = await this.attachStats(withTags, actorUserId);
    return { success: true, data: enriched };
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
    const withTags = await this.attachTags(items);
    const enriched = await this.attachStats(withTags, userId);
    return { success: true, data: enriched };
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
      tag_ids?: number[];
      tags?: Array<string | { id?: number; name?: string; slug?: string }>;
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
    const publicationId = await this.resolvePublicationId(
      actor.userId,
      dto.publication_id,
      true,
    );

    const entity = this.postRepo.create({
      author_id: String(actor.userId),
      publication_id: publicationId as any,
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
    await this.syncPostTags(saved.id, dto.tag_ids, dto.tags);
    const [enriched] = await this.attachTags([saved]);

    return {
      success: true,
      message: targetStatus === 'draft' ? 'Đã lưu bản nháp.' : 'Đã gửi bài viết chờ kiểm duyệt.',
      data: enriched,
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
      publication_id?: number | string | null;
      tag_ids?: number[];
      tags?: Array<string | { id?: number; name?: string; slug?: string }>;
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
    if (dto.publication_id !== undefined) {
      const nextPublicationId = await this.resolvePublicationId(
        Number(post.author_id),
        dto.publication_id,
        true,
      );
      if (nextPublicationId !== null && actor.role !== 'admin') {
        const [pub] = await this.dataSource.query(
          'SELECT owner_id FROM publications WHERE id = ? LIMIT 1',
          [Number(nextPublicationId)],
        );
        if (pub && Number(pub.owner_id) !== Number(post.author_id)) {
          throw new ForbiddenException('Bạn không thể gán bài vào kênh của người khác.');
        }
      }
      post.publication_id = nextPublicationId as any;
    }

    if (dto.status === 'draft') {
      post.status = 'draft';
    } else if (dto.status === 'pending') {
      post.status = 'pending';
      post.reject_reason = null;
    }

    const saved = await this.postRepo.save(post);
    await this.syncPostTags(saved.id, dto.tag_ids, dto.tags);
    const [enriched] = await this.attachTags([saved]);

    return { success: true, message: 'Đã cập nhật bài viết.', data: enriched };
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
    const withAuthors = await this.attachAuthors(items);
    const withTags = await this.attachTags(withAuthors);
    const enriched = await this.attachStats(withTags);
    return { success: true, data: enriched };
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

  async getPostReactions(postId: number, userId?: number | null) {
    const rows: Array<{ type: string; count: number }> = await this.dataSource.query(
      `SELECT \`type\`, COUNT(*) AS \`count\`
       FROM \`reactions\`
       WHERE \`target_type\` = 'post' AND \`target_id\` = ?
       GROUP BY \`type\``,
      [postId],
    );

    const counts: Record<string, number> = {};
    let total = 0;
    for (const r of rows) {
      counts[r.type] = Number(r.count || 0);
      total += counts[r.type];
    }

    let userReaction: string | null = null;
    if (userId) {
      const mine: Array<{ type: string }> = await this.dataSource.query(
        `SELECT \`type\`
         FROM \`reactions\`
         WHERE \`target_type\` = 'post' AND \`target_id\` = ? AND \`user_id\` = ?
         LIMIT 1`,
        [postId, userId],
      );
      userReaction = mine?.[0]?.type || null;
    }

    return { success: true, data: { counts, total, user_reaction: userReaction } };
  }

  async togglePostReaction(postId: number, userId: number | null, type = 'like') {
    if (!userId) {
      throw new ForbiddenException('Vui lòng đăng nhập để thả cảm xúc.');
    }

    const post = await this.postRepo.findOne({ where: { id: String(postId) } });
    if (!post) throw new NotFoundException('Không tìm thấy bài viết.');

    const existing: Array<{ id: number; type: string }> = await this.dataSource.query(
      `SELECT \`id\`, \`type\`
       FROM \`reactions\`
       WHERE \`target_type\` = 'post' AND \`target_id\` = ? AND \`user_id\` = ?
       LIMIT 1`,
      [postId, userId],
    );

    if (existing.length > 0) {
      if (existing[0].type === type) {
        await this.dataSource.query('DELETE FROM `reactions` WHERE `id` = ?', [existing[0].id]);
      } else {
        await this.dataSource.query('UPDATE `reactions` SET `type` = ? WHERE `id` = ?', [
          type,
          existing[0].id,
        ]);
      }
    } else {
      await this.dataSource.query(
        `INSERT INTO \`reactions\` (\`target_type\`, \`target_id\`, \`user_id\`, \`type\`, \`created_at\`)
         VALUES ('post', ?, ?, ?, NOW())`,
        [postId, userId, type],
      );
    }

    return this.getPostReactions(postId, userId);
  }

  async getPostComments(postId: number) {
    const rows: Array<any> = await this.dataSource.query(
      `SELECT c.id, c.post_id, c.user_id, c.parent_id, c.content, c.created_at,
              u.display_name, u.handle, u.avatar_url
       FROM comments c
       LEFT JOIN users u ON u.id = c.user_id
       WHERE c.post_id = ?
       ORDER BY c.created_at ASC, c.id ASC`,
      [postId],
    );

    const data = rows.map((r) => ({
      id: String(r.id),
      post_id: String(r.post_id),
      user_id: String(r.user_id),
      parent_id: r.parent_id != null ? String(r.parent_id) : null,
      content: r.content,
      created_at: r.created_at,
      author: {
        id: String(r.user_id),
        display_name: r.display_name || 'Thành viên',
        handle: r.handle || 'user',
        avatar_url: r.avatar_url || null,
      },
    }));

    return { success: true, data };
  }

  async createComment(
    postId: number,
    userId: number | null,
    content: string,
    parentId?: number | null,
  ) {
    if (!userId) {
      throw new ForbiddenException('Vui lòng đăng nhập để bình luận.');
    }
    const text = (content || '').trim();
    if (!text) {
      throw new BadRequestException('Nội dung bình luận không được để trống.');
    }

    const post = await this.postRepo.findOne({ where: { id: String(postId) } });
    if (!post) throw new NotFoundException('Không tìm thấy bài viết.');

    const result = await this.dataSource.query(
      'INSERT INTO `comments` (`post_id`, `user_id`, `parent_id`, `content`, `created_at`) VALUES (?, ?, ?, ?, NOW())',
      [postId, userId, parentId || null, text],
    );

    const insertedId = result?.insertId;
    const rows = await this.dataSource.query(
      `SELECT c.id, c.post_id, c.user_id, c.parent_id, c.content, c.created_at,
              u.display_name, u.handle, u.avatar_url
       FROM comments c
       LEFT JOIN users u ON u.id = c.user_id
       WHERE c.id = ? LIMIT 1`,
      [insertedId],
    );

    const r = rows?.[0];
    return {
      success: true,
      message: 'Đã đăng bình luận.',
      data: r
        ? {
            id: String(r.id),
            post_id: String(r.post_id),
            user_id: String(r.user_id),
            parent_id: r.parent_id != null ? String(r.parent_id) : null,
            content: r.content,
            created_at: r.created_at,
            author: {
              id: String(r.user_id),
              display_name: r.display_name || 'Thành viên',
              handle: r.handle || 'user',
              avatar_url: r.avatar_url || null,
            },
          }
        : null,
    };
  }

  async createReport(
    reporterId: number | null,
    dto: {
      target_type: 'post' | 'comment' | 'note';
      post_id?: number | null;
      comment_id?: number | null;
      note_id?: number | null;
      reason: string;
    },
  ) {
    if (!reporterId) {
      throw new ForbiddenException('Vui lòng đăng nhập để gửi báo cáo.');
    }
    const reason = (dto.reason || '').trim();
    if (!reason) {
      throw new BadRequestException('Vui lòng nhập lý do báo cáo vi phạm.');
    }

    const targetType = dto.target_type || 'post';
    await this.dataSource.query(
      `INSERT INTO \`reports\`
       (\`reporter_id\`, \`target_type\`, \`post_id\`, \`comment_id\`, \`note_id\`, \`reason\`, \`status\`, \`created_at\`)
       VALUES (?, ?, ?, ?, ?, ?, 'pending', NOW())`,
      [
        reporterId,
        targetType,
        dto.post_id || null,
        dto.comment_id || null,
        dto.note_id || null,
        reason,
      ],
    );

    return {
      success: true,
      message: 'Đã gửi báo cáo vi phạm cho quản trị viên.',
    };
  }
}
