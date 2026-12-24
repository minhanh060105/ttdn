import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { PublicationsService } from './publications.service';
import {
  CurrentUser,
  JwtAuthGuard,
  OptionalJwtAuthGuard,
  Roles,
  RolesGuard,
  type AuthenticatedActor,
} from '../auth/jwt-auth.guard';

@Controller('api')
export class PublicationsController {
  constructor(private readonly publicationsService: PublicationsService) {}

  @Get('publications')
  @UseGuards(OptionalJwtAuthGuard)
  async findAll(@CurrentUser() actor?: AuthenticatedActor | null) {
    const data = await this.publicationsService.findAll(actor?.id ?? null);
    return { success: true, data };
  }

  @Get('publications/:id/posts')
  @UseGuards(OptionalJwtAuthGuard)
  async getPosts(
    @Param('id') id: string,
    @CurrentUser() actor?: AuthenticatedActor | null,
  ) {
    const data = await this.publicationsService.getPublicationDetailWithPosts(
      Number(id),
      actor?.id ?? null,
    );
    return { success: true, data };
  }

  @Get('subscriptions/me')
  @UseGuards(JwtAuthGuard)
  async mySubscriptions(@CurrentUser() actor: AuthenticatedActor) {
    const data = await this.publicationsService.getSubscriptionsByUser(actor.id);
    return { success: true, data };
  }

  @Post('publications')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('blogger', 'admin')
  async create(@Body() body: any, @CurrentUser() actor: AuthenticatedActor) {
    const data = await this.publicationsService.create(actor.id, body);
    return { success: true, data };
  }

  @Put('publications/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('blogger', 'admin')
  async update(
    @Param('id') id: string,
    @Body() body: any,
    @CurrentUser() actor: AuthenticatedActor,
  ) {
    const data = await this.publicationsService.update(
      Number(id),
      actor.id,
      body,
    );
    return { success: true, data };
  }

  @Delete('publications/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('blogger', 'admin')
  async remove(
    @Param('id') id: string,
    @CurrentUser() actor: AuthenticatedActor,
  ) {
    await this.publicationsService.remove(Number(id), actor.id);
    return { success: true };
  }

  @Post('publications/:id/subscribe')
  @UseGuards(JwtAuthGuard)
  async subscribe(
    @Param('id') id: string,
    @CurrentUser() actor: AuthenticatedActor,
  ) {
    const data = await this.publicationsService.subscribe(
      Number(id),
      actor.id,
    );
    return { success: true, subscribed: true, data };
  }

  @Delete('publications/:id/subscribe')
  @UseGuards(JwtAuthGuard)
  async unsubscribe(
    @Param('id') id: string,
    @CurrentUser() actor: AuthenticatedActor,
  ) {
    const data = await this.publicationsService.unsubscribe(
      Number(id),
      actor.id,
    );
    return { success: true, subscribed: false, data };
  }
}
