import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export type PostStatus = 'draft' | 'pending' | 'published' | 'rejected';

@Entity('posts')
export class Post {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id: string;

  @Column({ type: 'bigint' })
  author_id: string;

  @Column({ type: 'bigint' })
  publication_id: string;

  @Column({ type: 'int', nullable: true })
  category_id: number | null;

  @Column({ type: 'int' })
  language_id: number;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'varchar', length: 255 })
  slug: string;

  @Column({ type: 'varchar', length: 35, default: 'vi' })
  original_language: string;

  @Column({ type: 'longtext' })
  content: string;

  @Column({ type: 'longtext', nullable: true })
  thumbnail_url: string | null;

  @Column({
    type: 'varchar',
    length: 20,
    default: 'draft',
  })
  status: PostStatus;

  @Column({ type: 'bigint', nullable: true })
  reviewed_by: string | null;

  @Column({ type: 'timestamp', nullable: true })
  reviewed_at: Date | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  reject_reason: string | null;

  @Column({ type: 'timestamp', nullable: true })
  published_at: Date | null;

  @Column({ type: 'bigint', unsigned: true, default: 0 })
views_count: string;


  @CreateDateColumn({ type: 'timestamp' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamp' })
  updated_at: Date;
}
