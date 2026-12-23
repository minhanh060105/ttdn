import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('pending_registrations')
export class PendingRegistration {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id: string;

  @Column({ type: 'varchar', length: 255, unique: true })
  email: string;

  @Column({ type: 'varchar', length: 30, nullable: true })
  handle: string | null;

  @Column({ type: 'text' })
  password_hash: string;

  @Column({ type: 'varchar', length: 35, default: 'vi' })
  preferred_language: string;

  @Column({ type: 'varchar', length: 255 })
  otp_hash: string;

  @Column({ type: 'datetime' })
  expires_at: Date;

  @Column({ type: 'int', default: 0 })
  attempts: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
