import { Controller, Get, Headers, Patch } from '@nestjs/common';
import { NotificationsService } from './notifications.service';

@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  list(@Headers('x-user-id') userId?: string) {
    return this.notificationsService.getNotifications(userId);
  }

  @Patch('read-all')
  markAllRead(@Headers('x-user-id') userId?: string) {
    return this.notificationsService.markAllRead(userId);
  }
}
