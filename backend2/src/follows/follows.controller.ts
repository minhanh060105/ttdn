import { Controller, Get, Headers, Param, Post } from '@nestjs/common';
import { FollowsService } from './follows.service';

@Controller('follows')
export class FollowsController {
  constructor(private readonly followsService: FollowsService) {}

  @Post(':targetUserId/toggle')
  toggle(
    @Param('targetUserId') targetUserId: string,
    @Headers('x-user-id') currentUserId?: string,
  ) {
    return this.followsService.toggleFollow(currentUserId, targetUserId);
  }

  @Get(':userId/stats')
  stats(
    @Param('userId') userId: string,
    @Headers('x-user-id') currentUserId?: string,
  ) {
    return this.followsService.getStats(userId, currentUserId);
  }

  @Get(':userId/followers')
  followers(
    @Param('userId') userId: string,
    @Headers('x-user-id') currentUserId?: string,
  ) {
    return this.followsService.getFollowers(userId, currentUserId);
  }

  @Get(':userId/following')
  following(
    @Param('userId') userId: string,
    @Headers('x-user-id') currentUserId?: string,
  ) {
    return this.followsService.getFollowing(userId, currentUserId);
  }
}
