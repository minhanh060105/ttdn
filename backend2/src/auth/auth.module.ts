import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '../entities/user.entity';
import { Role } from '../entities/role.entity';
import { RefreshToken } from '../entities/refresh-token.entity';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { MailService } from './mail.service';
import {
  JwtAuthGuard,
  OptionalJwtAuthGuard,
  RolesGuard,
  getJwtSecret,
  JWT_ISSUER,
  JWT_AUDIENCE,
} from './jwt-auth.guard';

@Module({
  imports: [
    TypeOrmModule.forFeature([User, Role, RefreshToken]),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const secret =
          (config.get<string>('JWT_SECRET') || '').trim() || getJwtSecret();
        return {
          secret,
          signOptions: {
            expiresIn: '15m',
            issuer: config.get<string>('JWT_ISSUER') || JWT_ISSUER,
            audience: config.get<string>('JWT_AUDIENCE') || JWT_AUDIENCE,
          },
        };
      },
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    MailService,
    JwtAuthGuard,
    OptionalJwtAuthGuard,
    RolesGuard,
  ],
  exports: [
    AuthService,
    JwtModule,
    JwtAuthGuard,
    OptionalJwtAuthGuard,
    RolesGuard,
  ],
})
export class AuthModule {}
