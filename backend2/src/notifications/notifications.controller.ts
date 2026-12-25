import { Controller, Get, Param, ParseIntPipe, Patch, UseGuards } from '@nestjs/common';
import { CurrentUser, JwtAuthGuard, type AuthenticatedActor } from '../auth/jwt-auth.guard';
import { NotificationsService } from './notifications.service';

@Controller('api/notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  @UseGuards(JwtAuthGuard)
  list(@CurrentUser() actor: AuthenticatedActor) {
    return this.notificationsService.getNotifications(String(actor.id));
  }

  @Patch('read-all')
  @UseGuards(JwtAuthGuard)
  markAllRead(@CurrentUser() actor: AuthenticatedActor) {
    return this.notificationsService.markAllRead(Number(actor.id));
  }

  @Patch(':id/read')
  @UseGuards(JwtAuthGuard)
  markOneRead(@Param('id', ParseIntPipe) id: number, @CurrentUser() actor: AuthenticatedActor) {
    return this.notificationsService.markOneRead(actor.id, id);
  }
}
