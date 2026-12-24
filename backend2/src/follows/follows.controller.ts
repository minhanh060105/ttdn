import {
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { FollowsService } from './follows.service';
import {
  CurrentUser,
  JwtAuthGuard,
  OptionalJwtAuthGuard,
  type AuthenticatedActor,
} from '../auth/jwt-auth.guard';

@Controller('follows')
export class FollowsController {
  constructor(private readonly followsService: FollowsService) {}

  @Post(':targetUserId/toggle')
  @UseGuards(JwtAuthGuard)
  toggle(
    @Param('targetUserId') targetUserId: string,
    @CurrentUser() user: AuthenticatedActor,
  ) {
    return this.followsService.toggleFollow(String(user.id), targetUserId);
  }

  @Get('stats')
  @UseGuards(OptionalJwtAuthGuard)
  batchStats(
    @Query('ids') ids?: string,
    @CurrentUser() user?: AuthenticatedActor | null,
  ) {
    return this.followsService.getBatchStats(
      ids,
      user?.id != null ? String(user.id) : undefined,
    );
  }

  @Get(':userId/stats')
  @UseGuards(OptionalJwtAuthGuard)
  stats(
    @Param('userId') userId: string,
    @CurrentUser() user?: AuthenticatedActor | null,
  ) {
    return this.followsService.getStats(
      userId,
      user?.id != null ? String(user.id) : undefined,
    );
  }

  @Get(':userId/followers')
  @UseGuards(OptionalJwtAuthGuard)
  followers(
    @Param('userId') userId: string,
    @CurrentUser() user?: AuthenticatedActor | null,
  ) {
    return this.followsService.getFollowers(
      userId,
      user?.id != null ? String(user.id) : undefined,
    );
  }

  @Get(':userId/following')
  @UseGuards(OptionalJwtAuthGuard)
  following(
    @Param('userId') userId: string,
    @CurrentUser() user?: AuthenticatedActor | null,
  ) {
    return this.followsService.getFollowing(
      userId,
      user?.id != null ? String(user.id) : undefined,
    );
  }
}
