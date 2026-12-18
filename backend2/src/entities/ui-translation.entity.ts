import { Entity, PrimaryGeneratedColumn, Column } from 'typeorm';

@Entity('ui_translations')
export class UiTranslation {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id: string;

  @Column({ type: 'int' })
  language_id: number;

  @Column({ type: 'varchar', length: 255 })
  translation_key: string;

  @Column({ type: 'text' })
  translation_value: string;
}