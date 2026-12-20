import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Put,
  Query,
} from '@nestjs/common';
import { UsersService } from './users.service';

interface UpdateProfileDto {
  display_name?: string;
  handle?: string;
  bio?: string | null;
  avatar_url?: string | null;
  preferred_language?: string;
}

@Controller('api/users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('suggested-authors')
  async getSuggestedAuthors(
    @Headers('x-user-id') userIdHeader?: string,
    @Query('interests') interests?: string,
    @Query('limit') limit?: string,
  ) {
    const userId =
      userIdHeader && /^\d+$/.test(userIdHeader.trim())
        ? Number(userIdHeader.trim())
        : null;
    const interestIds = (interests || '')
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n > 0);

    const data = await this.usersService.getSuggestedAuthors(
      userId,
      interestIds,
      limit ? Number(limit) : 5,
    );
    return { success: true, data };
  }

  @Get(':identifier')
  getProfile(@Param('identifier') identifier: string) {
    return this.usersService.findByIdentifier(identifier);
  }

  @Put(':identifier')
  @HttpCode(HttpStatus.OK)
  updateProfile(
    @Param('identifier') identifier: string,
    @Body() body: UpdateProfileDto,
  ) {
    return this.usersService.updateProfile(identifier, body);
  }
}
