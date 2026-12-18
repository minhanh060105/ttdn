import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Role } from './entities/role.entity';
import { User } from './entities/user.entity';
import { Language } from './entities/language.entity';
import { UiTranslation } from './entities/ui-translation.entity';
import { Post } from './entities/post.entity';
import { AuthModule } from './auth/auth.module';
import { TranslationsModule } from './translations/translations.module';
import { AdminModule } from './admin/admin.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'mysql',
        host: config.get<string>('DB_HOST', '127.0.0.1'),
        port: Number(config.get<number>('DB_PORT', 3306)),
        username: config.get<string>('DB_USER', 'root'),
        password: config.get<string>('DB_PASSWORD', ''),
        database: config.get<string>('DB_NAME', 'blog_database'),
        entities: [Role, User, Language, UiTranslation, Post],
        synchronize: false,
      }),
    }),
    AuthModule,
    TranslationsModule,
    AdminModule,
  ],
})
export class AppModule {}