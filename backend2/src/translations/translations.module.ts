import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Language } from '../entities/language.entity';
import { UiTranslation } from '../entities/ui-translation.entity';
import { TranslationsController } from './translations.controller';
import { TranslationsService } from './translations.service';

@Module({
  imports: [TypeOrmModule.forFeature([Language, UiTranslation])],
  controllers: [TranslationsController],
  providers: [TranslationsService],
})
export class TranslationsModule {}