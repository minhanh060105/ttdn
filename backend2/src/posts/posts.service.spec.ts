import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PostsService } from './posts.service';

describe('PostsService', () => {
  const service = (findOne = jest.fn()) =>
    new PostsService(
      { findOne } as never,
      {} as never,
      {} as never,
    );

  it('returns 404 when a public slug does not match a published post', async () => {
    const findOne = jest.fn().mockResolvedValue(null);
    await expect(service(findOne).findPublishedBySlug('missing')).rejects.toBeInstanceOf(NotFoundException);
    expect(findOne).toHaveBeenCalledWith({ where: { slug: 'missing', status: 'published' } });
  });

  it('rejects malformed author ids before querying posts', async () => {
    const findOne = jest.fn();
    await expect(service(findOne).findPublishedByAuthorId('bad-id')).rejects.toBeInstanceOf(BadRequestException);
    expect(findOne).not.toHaveBeenCalled();
  });
});
