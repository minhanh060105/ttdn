import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  CurrentUser,
  JwtAuthGuard,
  OptionalJwtAuthGuard,
  type AuthenticatedActor,
} from '../auth/jwt-auth.guard';
import { InteractionsService } from './interactions.service';

@Controller('api/posts')
export class InteractionsController {
  constructor(private readonly interactionsService: InteractionsService) {}

  @Get(':id/reactions')
  @UseGuards(OptionalJwtAuthGuard)
  getReactions(
    @Param('id') postId: string,
    @CurrentUser() user: AuthenticatedActor | null,
  ) {
    return this.interactionsService.getPostReactions(postId, user?.id ?? null);
  }

  @Post(':id/reactions')
  @UseGuards(JwtAuthGuard)
  toggleReaction(
    @Param('id') postId: string,
    @CurrentUser() user: AuthenticatedActor,
    @Body() body: { type?: string },
  ) {
    return this.interactionsService.togglePostReaction(
      postId,
      user.id,
      body?.type,
    );
  }

  @Get(':id/comments')
  @UseGuards(OptionalJwtAuthGuard)
  getComments(@Param('id') postId: string) {
    return this.interactionsService.getPostComments(postId);
  }

  @Post(':id/comments')
  @UseGuards(JwtAuthGuard)
  createComment(
    @Param('id') postId: string,
    @CurrentUser() user: AuthenticatedActor,
    @Body() body: { content?: string; parent_id?: number | null },
  ) {
    return this.interactionsService.createPostComment(
      postId,
      user.id,
      body?.content,
      body?.parent_id ?? null,
    );
  }
}
