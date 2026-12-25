import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { PostsService } from './posts.service';
import {
  CurrentUser,
  JwtAuthGuard,
  OptionalJwtAuthGuard,
  Roles,
  RolesGuard,
  type AuthenticatedActor,
} from '../auth/jwt-auth.guard';

@Controller('posts')
export class PostsController {
  constructor(private readonly postsService: PostsService) {}

  private toServiceActor(actor?: AuthenticatedActor | null) {
    return {
      userId: actor?.id ?? null,
      role: (actor?.role || 'user').toLowerCase(),
    };
  }

  private parseCategoryIds(raw?: string): number[] {
    return (raw || '')
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n > 0);
  }

  @Get('recommended')
  @UseGuards(OptionalJwtAuthGuard)
  getRecommended(
    @Query('categoryIds') categoryIdsRaw?: string,
    @Query('limit') limitRaw?: string,
    @Query('q') q?: string,
    @Query('lang') lang?: string,
    @Query('strict_lang') strictLang?: string,
    @CurrentUser() actor?: AuthenticatedActor | null,
  ) {
    const categoryIds = this.parseCategoryIds(categoryIdsRaw);
    const limit = Math.min(Math.max(Number(limitRaw) || 12, 1), 30);
    const isStrictLang =
      strictLang === '1' || String(strictLang || '').toLowerCase() === 'true';

    return this.postsService.getRecommendedPosts({
      categoryIds,
      limit,
      q,
      lang,
      strictLang: isStrictLang,
      actorUserId: actor?.id ?? null,
    });
  }

  @Get('trending')
  @UseGuards(OptionalJwtAuthGuard)
  getTrending(
    @Query('lang') lang?: string,
    @Query('categoryIds') categoryIdsRaw?: string,
    @Query('limit') limitRaw?: string,
    @CurrentUser() actor?: AuthenticatedActor | null,
  ) {
    const categoryIds = this.parseCategoryIds(categoryIdsRaw);
    const limit = Math.min(Math.max(Number(limitRaw) || 50, 1), 100);

    return this.postsService.getTrendingPosts({
      lang,
      strictLang: true,
      categoryIds,
      limit,
      actorUserId: actor?.id ?? null,
    });
  }

  @Get()
  @UseGuards(OptionalJwtAuthGuard)
  findPublished(
    @Query('q') q?: string,
    @Query('feed') feed?: 'for_you' | 'following' | 'latest',
    @Query('seen') seen?: string,
    @Query('lang') lang?: string,
    @Query('strict_lang') strictLang?: string,
    @Query('categoryIds') categoryIdsRaw?: string,
    @Query('tag') tag?: string,
    @CurrentUser() actor?: AuthenticatedActor | null,
  ) {
    const userId = actor?.id ?? null;
    const seenIds = (seen || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const categoryIds = this.parseCategoryIds(categoryIdsRaw);
    const isStrictLang =
      strictLang === '1' || String(strictLang || '').toLowerCase() === 'true';

    if (feed || userId || categoryIds.length > 0) {
      return this.postsService.findFeed(
        userId,
        feed || 'for_you',
        q,
        seenIds,
        lang,
        isStrictLang,
        categoryIds,
      );
    }
    return this.postsService.findPublished(q, lang, isStrictLang, userId, tag);
  }

  @Get('mine')
  @UseGuards(JwtAuthGuard)
  findMine(
    @CurrentUser() actor: AuthenticatedActor,
    @Query('status') status?: string,
  ) {
    return this.postsService.findMine(actor.id, status);
  }

  @Get('admin/review')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  findForAdmin(@Query('status') status?: string) {
    return this.postsService.findForAdmin(status);
  }

  @Get('slug/:slug')
  findPublishedBySlug(@Param('slug') slug: string) {
    return this.postsService.findPublishedBySlug(slug);
  }

  @Get('author/:userId')
  findPublishedByAuthor(@Param('userId') userId: string) {
    return this.postsService.findPublishedByAuthorId(userId);
  }

  @Post('reports')
  @UseGuards(JwtAuthGuard)
  createReport(
    @CurrentUser() actor: AuthenticatedActor,
    @Body()
    body: {
      target_type: 'post' | 'comment' | 'note';
      post_id?: number;
      comment_id?: number;
      note_id?: number;
      reason: string;
    },
  ) {
    return this.postsService.createReport(actor.id, body);
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('blogger', 'admin')
  create(
    @CurrentUser() actor: AuthenticatedActor,
    @Body()
    body: {
      title: string;
      slug?: string;
      content?: string;
      content_html?: string;
      thumbnail_url?: string | null;
      cover_image?: string | null;
      category_id?: number | null;
      language_id?: number | null;
      publication_id?: number | string | null;
      status?: 'draft' | 'pending';
    },
  ) {
    return this.postsService.create(this.toServiceActor(actor), body);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('blogger', 'admin')
  updateMine(
    @Param('id') id: string,
    @CurrentUser() actor: AuthenticatedActor,
    @Body()
    body: {
      title?: string;
      slug?: string;
      content?: string;
      content_html?: string;
      thumbnail_url?: string | null;
      cover_image?: string | null;
      category_id?: number | null;
      language_id?: number | null;
      publication_id?: number | string | null;
      status?: 'draft' | 'pending';
    },
  ) {
    return this.postsService.updateMine(
      Number(id),
      this.toServiceActor(actor),
      body,
    );
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('blogger', 'admin')
  deleteMine(
    @Param('id') id: string,
    @CurrentUser() actor: AuthenticatedActor,
  ) {
    return this.postsService.deleteMine(Number(id), this.toServiceActor(actor));
  }

  @Delete(':postId/comments/:commentId')
  @UseGuards(JwtAuthGuard)
  deleteCommentOnMyPost(
    @Param('postId') postId: string,
    @Param('commentId') commentId: string,
    @CurrentUser() actor: AuthenticatedActor,
  ) {
    return this.postsService.deleteCommentOnMyPost(
      Number(postId),
      Number(commentId),
      this.toServiceActor(actor),
    );
  }

  @Patch(':id/approve')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  approvePost(
    @Param('id') id: string,
    @CurrentUser() actor: AuthenticatedActor,
  ) {
    return this.postsService.reviewPost(Number(id), 'published', actor.id);
  }

  @Patch(':id/reject')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  rejectPost(
    @Param('id') id: string,
    @CurrentUser() actor: AuthenticatedActor,
    @Body() body: { reject_reason?: string; rejection_reason?: string },
  ) {
    const reason = body?.reject_reason ?? body?.rejection_reason;
    return this.postsService.reviewPost(
      Number(id),
      'rejected',
      actor.id,
      reason,
    );
  }

  @Get(':id/reactions')
  @UseGuards(OptionalJwtAuthGuard)
  getReactions(
    @Param('id') id: string,
    @CurrentUser() actor?: AuthenticatedActor | null,
  ) {
    return this.postsService.getPostReactions(Number(id), actor?.id ?? null);
  }

  @Post(':id/reactions')
  @UseGuards(JwtAuthGuard)
  toggleReaction(
    @Param('id') id: string,
    @CurrentUser() actor: AuthenticatedActor,
    @Body() body: { type?: string },
  ) {
    return this.postsService.togglePostReaction(
      Number(id),
      actor.id,
      body?.type || 'like',
    );
  }

  @Get(':id/comments')
  getComments(@Param('id') id: string) {
    return this.postsService.getPostComments(Number(id));
  }

  @Post(':id/comments')
  @UseGuards(JwtAuthGuard)
  createComment(
    @Param('id') id: string,
    @CurrentUser() actor: AuthenticatedActor,
    @Body() body: { content: string; parent_id?: number | null },
  ) {
    return this.postsService.createComment(
      Number(id),
      actor.id,
      body?.content,
      body?.parent_id,
    );
  }
}
