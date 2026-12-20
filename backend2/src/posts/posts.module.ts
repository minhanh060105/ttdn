import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Post } from '../entities/post.entity';
import { PostsController } from './posts.controller';
import { PostsService } from './posts.service';
import { PublicationsModule } from '../publications/publications.module';

@Module({
  imports: [TypeOrmModule.forFeature([Post]), PublicationsModule],
  controllers: [PostsController],
  providers: [PostsService],
  exports: [PostsService],
})
export class PostsModule {}
