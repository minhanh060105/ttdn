import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Language } from '../entities/language.entity';
import { UiTranslation } from '../entities/ui-translation.entity';

@Injectable()
export class TranslationsService {
  constructor(
    @InjectRepository(Language)
    private readonly langRepo: Repository<Language>,
    @InjectRepository(UiTranslation)
    private readonly transRepo: Repository<UiTranslation>,
  ) {}

  async getByCode(code: string) {
    const lang = await this.langRepo.findOne({ where: { code, is_active: true } });
    if (!lang) {
      throw new NotFoundException(`Ngôn ngữ "${code}" không tồn tại hoặc đang tắt.`);
    }

    const items = await this.transRepo.find({ where: { language_id: lang.id } });
    const translations: Record<string, string> = {};
    for (const item of items) {
      translations[item.translation_key] = item.translation_value;
    }

    return { code: lang.code, name: lang.name, translations };
  }

  async listLanguages() {
    const languages = await this.langRepo.find({
      where: { is_active: true },
      select: ['id', 'code', 'name', 'is_default', 'is_active'],
      order: { id: 'ASC' },
    });
    return { success: true, data: languages };
  }
}
