import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { PostsService } from './posts.service';

@Controller('posts')
export class PostsController {
  constructor(private readonly postsService: PostsService) {}

  private parseActor(userIdHeader?: string, roleHeader?: string) {
    const userId =
      userIdHeader && Number.isFinite(Number(userIdHeader))
        ? Number(userIdHeader)
        : null;
    const role = (roleHeader || 'user').toLowerCase();
    return { userId, role };
  }

  private parseCategoryIds(raw?: string): number[] {
    return (raw || '')
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n > 0);
  }

  @Get('recommended')
  getRecommended(
    @Query('categoryIds') categoryIdsRaw?: string,
    @Query('limit') limitRaw?: string,
    @Query('q') q?: string,
    @Query('lang') lang?: string,
    @Query('strict_lang') strictLang?: string,
    @Headers('x-user-id') userIdHeader?: string,
  ) {
    const userId =
      userIdHeader && Number.isFinite(Number(userIdHeader))
        ? Number(userIdHeader)
        : null;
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
      actorUserId: userId,
    });
  }

  @Get()
  findPublished(
    @Query('q') q?: string,
    @Query('feed') feed?: 'for_you' | 'following' | 'latest',
    @Query('seen') seen?: string,
    @Query('lang') lang?: string,
    @Query('strict_lang') strictLang?: string,
    @Query('categoryIds') categoryIdsRaw?: string,
    @Headers('x-user-id') userIdHeader?: string,
  ) {
    const userId =
      userIdHeader && Number.isFinite(Number(userIdHeader))
        ? Number(userIdHeader)
        : null;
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
    return this.postsService.findPublished(q, lang, isStrictLang, userId);
  }

  @Get('mine')
  findMine(
    @Headers('x-user-id') userIdHeader?: string,
    @Query('status') status?: string,
  ) {
    const userId = userIdHeader ? Number(userIdHeader) : NaN;
    return this.postsService.findMine(userId, status);
  }

  @Get('admin/review')
  findForAdmin(@Query('status') status?: string) {
    return this.postsService.findForAdmin(status);
  }

  @Post('reports')
  createReport(
    @Headers('x-user-id') userIdHeader: string,
    @Body()
    body: {
      target_type: 'post' | 'comment' | 'note';
      post_id?: number;
      comment_id?: number;
      note_id?: number;
      reason: string;
    },
  ) {
    const userId = userIdHeader ? Number(userIdHeader) : null;
    return this.postsService.createReport(userId, body);
  }

  @Post(':id/view')
  incrementView(@Param('id') id: string) {
    return this.postsService.incrementView(Number(id));
  }

  @Post()
  create(
    @Headers('x-user-id') userIdHeader: string,
    @Headers('x-user-role') roleHeader: string,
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
    return this.postsService.create(
      this.parseActor(userIdHeader, roleHeader),
      body,
    );
  }

  @Patch(':id')
  updateMine(
    @Param('id') id: string,
    @Headers('x-user-id') userIdHeader: string,
    @Headers('x-user-role') roleHeader: string,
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
      this.parseActor(userIdHeader, roleHeader),
      body,
    );
  }

  @Delete(':id')
  deleteMine(
    @Param('id') id: string,
    @Headers('x-user-id') userIdHeader: string,
    @Headers('x-user-role') roleHeader: string,
  ) {
    return this.postsService.deleteMine(
      Number(id),
      this.parseActor(userIdHeader, roleHeader),
    );
  }

  @Delete(':postId/comments/:commentId')
  deleteCommentOnMyPost(
    @Param('postId') postId: string,
    @Param('commentId') commentId: string,
    @Headers('x-user-id') userIdHeader: string,
    @Headers('x-user-role') roleHeader: string,
  ) {
    return this.postsService.deleteCommentOnMyPost(
      Number(postId),
      Number(commentId),
      this.parseActor(userIdHeader, roleHeader),
    );
  }

  @Patch(':id/approve')
  approvePost(
    @Param('id') id: string,
    @Headers('x-user-id') reviewerHeader?: string,
  ) {
    const reviewerId = reviewerHeader ? Number(reviewerHeader) : null;
    return this.postsService.reviewPost(Number(id), 'published', reviewerId);
  }

  @Patch(':id/reject')
  rejectPost(
    @Param('id') id: string,
    @Headers('x-user-id') reviewerHeader: string,
    @Body() body: { reject_reason?: string; rejection_reason?: string },
  ) {
    const reviewerId = reviewerHeader ? Number(reviewerHeader) : null;
    const reason = body?.reject_reason ?? body?.rejection_reason;
    return this.postsService.reviewPost(
      Number(id),
      'rejected',
      reviewerId,
      reason,
    );
  }

  @Get(':id/reactions')
  getReactions(
    @Param('id') id: string,
    @Headers('x-user-id') userIdHeader?: string,
  ) {
    const userId = userIdHeader ? Number(userIdHeader) : null;
    return this.postsService.getPostReactions(Number(id), userId);
  }

  @Post(':id/reactions')
  toggleReaction(
    @Param('id') id: string,
    @Headers('x-user-id') userIdHeader: string,
    @Body() body: { type?: string },
  ) {
    const userId = userIdHeader ? Number(userIdHeader) : null;
    return this.postsService.togglePostReaction(
      Number(id),
      userId,
      body?.type || 'like',
    );
  }

  @Get(':id/comments')
  getComments(@Param('id') id: string) {
    return this.postsService.getPostComments(Number(id));
  }

  @Post(':id/comments')
  createComment(
    @Param('id') id: string,
    @Headers('x-user-id') userIdHeader: string,
    @Body() body: { content: string; parent_id?: number | null },
  ) {
    const userId = userIdHeader ? Number(userIdHeader) : null;
    return this.postsService.createComment(
      Number(id),
      userId,
      body?.content,
      body?.parent_id,
    );
  }
}