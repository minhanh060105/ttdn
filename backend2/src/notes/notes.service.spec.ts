import { ForbiddenException } from '@nestjs/common';
import { NotesService } from './notes.service';

describe('NotesService', () => {
  it('uses only documented note fields for paged reads', async () => {
    const query = jest.fn()
      .mockResolvedValueOnce([{ id: 7, author_id: 9, content: 'note', image_url: null, created_at: '2026-01-01' }])
      .mockResolvedValueOnce([{ total: 1 }]);
    const service = new NotesService({ query } as never);
    const result = await service.findAll(9, 1, 12);
    expect(result.items).toHaveLength(1);
    expect(query.mock.calls[0][0]).not.toContain('source_post_json');
    expect(query.mock.calls[0][1]).toEqual([9, 12, 0]);
  });

  it('refuses to edit a note owned by another user', async () => {
    const query = jest.fn().mockResolvedValue([{ id: 7, author_id: 11, content: 'note', image_url: null }]);
    const service = new NotesService({ query } as never);
    await expect(service.update(7, 9, { content: 'changed' })).rejects.toBeInstanceOf(ForbiddenException);
    expect(query).toHaveBeenCalledTimes(1);
  });
});
