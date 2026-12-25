import { NotificationsService } from './notifications.service';

describe('NotificationsService', () => {
  it('marks only the authenticated user notification as read', async () => {
    const update = jest.fn().mockResolvedValue({ affected: 1 });
    const service = new NotificationsService({ update } as never);
    await expect(service.markOneRead(9, 41)).resolves.toEqual({ success: true, updated: 1 });
    expect(update).toHaveBeenCalledWith(
      { id: 41, user_id: 9, is_read: false },
      { is_read: true },
    );
  });

  it('persists mark-all against unread rows owned by the user', async () => {
    const update = jest.fn().mockResolvedValue({ affected: 3 });
    const service = new NotificationsService({ update } as never);
    await expect(service.markAllRead(9)).resolves.toEqual({ success: true, updated: 3, unread_count: 0 });
    expect(update).toHaveBeenCalledWith(
      { user_id: 9, is_read: false },
      { is_read: true },
    );
  });
});
