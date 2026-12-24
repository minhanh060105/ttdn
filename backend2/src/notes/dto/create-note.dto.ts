import { IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateNoteDto {
  @IsOptional()
  @IsString()
  @MaxLength(280)
  content?: string;

  @IsOptional()
  @IsString()
  image_url?: string;

  @IsOptional()
  source_post?: {
    id?: number | null;
    title?: string;
    slug?: string;
    author_name?: string;
  } | null;
}
