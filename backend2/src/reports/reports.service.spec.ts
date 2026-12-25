import { BadRequestException } from '@nestjs/common';
import { ReportsService } from './reports.service';

describe('ReportsService', () => {
  it('rejects a report target that is outside the supported target types', async () => {
    const service = new ReportsService({ query: jest.fn() } as never, { create: jest.fn() } as never);
    await expect(
      service.createReport('8', { target_type: 'unknown' as never, target_id: 1, reason: 'test' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
