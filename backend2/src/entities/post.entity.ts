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

  @Column({ type: 'text' })
  slug: string;

  @Column({ type: 'varchar', length: 35 })
  original_language: string;

  @Column({
    type: 'enum',
    enum: ['draft', 'pending', 'published', 'rejected'],
    default: 'draft',
  })
  status: PostStatus;

  @Column({ type: 'bigint', nullable: true })
  reviewed_by: string | null;

  @Column({ type: 'datetime', nullable: true })
  reviewed_at: Date | null;

  @Column({ type: 'text', nullable: true })
  rejection_reason: string | null;

  @Column({ type: 'datetime', nullable: true })
  published_at: Date | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @Column({ type: 'datetime', nullable: true })
  deleted_at: Date | null;
}