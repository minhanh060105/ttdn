import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity('refresh_tokens')
export class RefreshToken {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id!: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 64 })
  jti!: string;

  @Index()
  @Column({ type: 'bigint' })
  user_id!: string;

  @Column({ type: 'char', length: 64 })
  token_hash!: string;

  @Index()
  @Column({ type: 'datetime' })
  expires_at!: Date;

  @Column({ type: 'datetime', nullable: true, default: null })
  revoked_at!: Date | null;

  @CreateDateColumn({ type: 'datetime' })
  created_at!: Date;
}
