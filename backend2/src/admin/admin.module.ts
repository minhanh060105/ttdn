import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '../entities/user.entity';
import { Post } from '../entities/post.entity';
import { Language } from '../entities/language.entity';
import { UiTranslation } from '../entities/ui-translation.entity';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';

@Module({
  imports: [TypeOrmModule.forFeature([User, Post, Language, UiTranslation])],
  controllers: [AdminController],
  providers: [AdminService],
})
export class AdminModule {}
