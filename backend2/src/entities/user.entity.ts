import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id: string;

  @Column({ type: 'bigint' })
  role_id: string;

  @Column({ type: 'varchar', length: 30, unique: true })
  handle: string;

  @Column({ type: 'text' })
  email: string;

  @Column({ type: 'text' })
  password_hash: string;

  @Column({ type: 'text' })
  display_name: string;

  @Column({ type: 'text', nullable: true })
  bio: string | null;

  @Column({ type: 'text', nullable: true })
  avatar_url: string | null;

  @Column({ type: 'varchar', length: 35, default: 'vi' })
  preferred_language: string;

  @Column({ type: 'datetime', nullable: true })
  email_verified_at: Date | null;

  @Column({ type: 'datetime', nullable: true })
  banned_at: Date | null;

  @Column({ type: 'text', nullable: true })
  ban_reason: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @Column({ type: 'datetime', nullable: true })
  deleted_at: Date | null;
}