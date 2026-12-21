import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

@Injectable()
export class TagsService {
  constructor(private readonly dataSource: DataSource) {}

  async findAll() {
    const rows = await this.dataSource.query(
      'SELECT id, name, slug FROM `tags` ORDER BY id ASC',
    );
    return { success: true, data: rows };
  }
}
