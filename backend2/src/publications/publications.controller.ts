import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Req,
} from '@nestjs/common';
import { PublicationsService } from './publications.service';

@Controller('api')
export class PublicationsController {
  constructor(private readonly publicationsService: PublicationsService) {}

  private resolveUserId(req: any, body?: any): number | null {
    if (req?.user?.id) return Number(req.user.id);
    if (req?.headers?.['x-user-id']) return Number(req.headers['x-user-id']);
    if (body?.user_id) return Number(body.user_id);
    if (body?.owner_id) return Number(body.owner_id);
    return null;
  }

  @Get('publications')
  async findAll(@Req() req: any) {
    const userId = this.resolveUserId(req);
    const data = await this.publicationsService.findAll(userId);
    return { success: true, data };
  }

  @Get('publications/:id/posts')
  async getPosts(@Param('id') id: string, @Req() req: any) {
    const userId = this.resolveUserId(req);
    const data = await this.publicationsService.getPublicationDetailWithPosts(
      Number(id),
      userId,
    );
    return { success: true, data };
  }

  @Get('subscriptions/me')
  async mySubscriptions(@Req() req: any) {
    const userId = this.resolveUserId(req);
    const data = await this.publicationsService.getSubscriptionsByUser(userId);
    return { success: true, data };
  }

  @Post('publications')
  async create(@Body() body: any, @Req() req: any) {
    const userId = this.resolveUserId(req, body);
    const data = await this.publicationsService.create(Number(userId), body);
    return { success: true, data };
  }

  @Put('publications/:id')
  async update(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    const userId = this.resolveUserId(req, body);
    const data = await this.publicationsService.update(Number(id), Number(userId), body);
    return { success: true, data };
  }

  @Delete('publications/:id')
  async remove(@Param('id') id: string, @Req() req: any) {
    const userId = this.resolveUserId(req);
    await this.publicationsService.remove(Number(id), userId);
    return { success: true };
  }

  @Post('publications/:id/subscribe')
  async subscribe(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    const userId = this.resolveUserId(req, body);
    const data = await this.publicationsService.subscribe(Number(id), Number(userId));
    return { success: true, subscribed: true, data };
  }

  @Delete('publications/:id/subscribe')
  async unsubscribe(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    const userId = this.resolveUserId(req, body);
    const data = await this.publicationsService.unsubscribe(Number(id), Number(userId));
    return { success: true, subscribed: false, data };
  }
}
