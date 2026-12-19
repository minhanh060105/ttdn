import { Body, Controller, Get, HttpCode, HttpStatus, Param, Put } from '@nestjs/common';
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
