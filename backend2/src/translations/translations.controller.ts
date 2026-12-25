import { Controller, Get, Query } from '@nestjs/common';
import { TranslationsService } from './translations.service';

@Controller('api/translations')
export class TranslationsController {
  constructor(private readonly translationsService: TranslationsService) {}

  @Get('languages')
  listLanguages() {
    return this.translationsService.listLanguages();
  }

  @Get()
  getTranslations(@Query('code') code?: string) {
    return this.translationsService.getByCode((code || 'en').toLowerCase());
  }
}
