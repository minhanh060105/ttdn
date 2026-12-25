import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { AdminService } from './admin.service';
import { JwtAuthGuard, Roles, RolesGuard } from '../auth/jwt-auth.guard';
import { CreateLanguageDto, UpdateLanguageDto } from './dto/language.dto';

@Controller('api/admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('users')
  getUsers() {
    return this.adminService.listUsers();
  }

  @Patch('users/:id/ban')
  banUser(
    @Param('id') id: string,
    @Body() body: { action: 'ban' | 'unban'; reason?: string },
  ) {
    return this.adminService.toggleBan(id, body.action, body.reason);
  }

  @Get('posts')
  getPendingPosts() {
    return this.adminService.listPendingPosts();
  }

  @Post('posts/:id/moderate')
  moderatePost(
    @Param('id') id: string,
    @Body()
    body: {
      status: 'published' | 'rejected';
      adminId?: string;
      rejection_reason?: string;
    },
  ) {
    return this.adminService.moderatePost(id, body.status, body.adminId, body.rejection_reason);
  }

  @Get('languages')
  getLanguages() {
    return this.adminService.listLanguages();
  }

  @Post('languages')
  createLanguage(@Body() body: CreateLanguageDto) {
    return this.adminService.createLanguage(body);
  }

  @Patch('languages/:id')
  updateLanguage(@Param('id', ParseIntPipe) id: number, @Body() body: UpdateLanguageDto) {
    return this.adminService.updateLanguage(id, body);
  }

  @Delete('languages/:id')
  deleteLanguage(@Param('id', ParseIntPipe) id: number) {
    return this.adminService.deleteLanguage(id);
  }
}
