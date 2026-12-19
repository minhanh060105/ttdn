import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { PostsService } from './posts.service';

interface CreatePostDto {
  title: string;
  slug?: string;
  content_html: string;
  cover_image?: string | null;
  category_id?: number | null;
  language_id?: number | null;
  status?: 'draft' | 'pending';
}

interface UpdatePostDto {
  title?: string;
  slug?: string;
  content_html?: string;
  cover_image?: string | null;
  category_id?: number | null;
  language_id?: number | null;
  status?: 'draft' | 'pending';
}

@Controller('api/posts')
export class PostsController {
  constructor(private readonly postsService: PostsService) {}

  private decodeBearerPayload(authHeader?: string): Record<string, any> | null {
    if (!authHeader) return null;
    const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
    if (!match) return null;
    const parts = match[1].split('.');
    if (parts.length !== 3) return null;
    try {
      const json = Buffer.from(parts[1], 'base64url').toString('utf8');
      return JSON.parse(json);
    } catch {
      return null;
    }
  }

  private parseActor(
    userIdHeader?: string,
    roleHeader?: string,
    authHeader?: string,
  ) {
    const jwt = this.decodeBearerPayload(authHeader);
    const rawId = userIdHeader ?? jwt?.sub ?? jwt?.userId ?? jwt?.id;
    const userId = Number(rawId);

    const rawRole = roleHeader ?? jwt?.role ?? '';
    let role = String(rawRole).toLowerCase();
    if (!role && jwt?.role_id !== undefined) {
      const roleId = Number(jwt.role_id);
      if (roleId === 1) role = 'admin';
      else if (roleId === 2) role = 'blogger';
      else if (roleId === 3) role = 'user';
    }

    return {
      userId: Number.isFinite(userId) && userId > 0 ? userId : null,
      role,
    };
  }

  @Get()
  findPublished(@Query('q') q?: string) {
    return this.postsService.findPublished(q);
  }

  @Get('mine')
  findMine(
    @Headers('x-user-id') userIdHeader?: string,
    @Headers('x-user-role') roleHeader?: string,
    @Headers('authorization') authHeader?: string,
    @Query('status') status?: string,
  ) {
    const actor = this.parseActor(userIdHeader, roleHeader, authHeader);
    return this.postsService.findMine(Number(actor.userId), status);
  }

  @Post()
  create(
    @Headers('x-user-id') userIdHeader: string | undefined,
    @Headers('x-user-role') roleHeader: string | undefined,
    @Headers('authorization') authHeader: string | undefined,
    @Body() body: CreatePostDto,
  ) {
    return this.postsService.create(
      this.parseActor(userIdHeader, roleHeader, authHeader),
      body,
    );
  }

  @Put(':id')
  updateMine(
    @Param('id', ParseIntPipe) id: number,
    @Headers('x-user-id') userIdHeader: string | undefined,
    @Headers('x-user-role') roleHeader: string | undefined,
    @Headers('authorization') authHeader: string | undefined,
    @Body() body: UpdatePostDto,
  ) {
    return this.postsService.updateMine(
      id,
      this.parseActor(userIdHeader, roleHeader, authHeader),
      body,
    );
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  deleteMine(
    @Param('id', ParseIntPipe) id: number,
    @Headers('x-user-id') userIdHeader: string | undefined,
    @Headers('x-user-role') roleHeader: string | undefined,
    @Headers('authorization') authHeader: string | undefined,
  ) {
    return this.postsService.deleteMine(
      id,
      this.parseActor(userIdHeader, roleHeader, authHeader),
    );
  }

  @Delete(':postId/comments/:commentId')
  @HttpCode(HttpStatus.OK)
  deleteCommentOnMyPost(
    @Param('postId', ParseIntPipe) postId: number,
    @Param('commentId', ParseIntPipe) commentId: number,
    @Headers('x-user-id') userIdHeader: string | undefined,
    @Headers('x-user-role') roleHeader: string | undefined,
    @Headers('authorization') authHeader: string | undefined,
  ) {
    return this.postsService.deleteCommentOnMyPost(
      postId,
      commentId,
      this.parseActor(userIdHeader, roleHeader, authHeader),
    );
  }

  @Get('admin/review')
  findForAdmin(@Query('status') status?: string) {
    return this.postsService.findForAdmin(status);
  }

  @Patch(':id/approve')
  approve(
    @Param('id', ParseIntPipe) id: number,
    @Headers('x-user-id') userIdHeader?: string,
    @Headers('authorization') authHeader?: string,
  ) {
    const actor = this.parseActor(userIdHeader, 'admin', authHeader);
    return this.postsService.reviewPost(id, 'published', actor.userId);
  }

  @Patch(':id/reject')
  reject(
    @Param('id', ParseIntPipe) id: number,
    @Headers('x-user-id') userIdHeader: string | undefined,
    @Headers('authorization') authHeader: string | undefined,
    @Body() body: { reject_reason?: string; rejection_reason?: string },
  ) {
    const actor = this.parseActor(userIdHeader, 'admin', authHeader);
    const reason = body?.rejection_reason ?? body?.reject_reason;
    return this.postsService.reviewPost(id, 'rejected', actor.userId, reason);
  }
}
