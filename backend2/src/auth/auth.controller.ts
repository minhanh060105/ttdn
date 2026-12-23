import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { AuthService } from './auth.service';

interface RegisterPayload {
  email: string;
  password: string;
  preferred_language?: string;
  handle?: string;
}

interface VerifyEmailPayload {
  email: string;
  otp?: string;
  code?: string;
}

interface CompleteProfilePayload {
  email: string;
  display_name?: string;
  handle?: string;
  bio?: string;
  avatar_url?: string | null;
  preferred_language?: string;
}

@Controller('api/auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  register(@Body() body: RegisterPayload) {
    return this.authService.register(body);
  }

  @Post('verify-email')
  @HttpCode(HttpStatus.OK)
  verifyEmail(@Body() body: VerifyEmailPayload) {
    return this.authService.verifyEmail(body);
  }

  @Post('resend-otp')
  @HttpCode(HttpStatus.OK)
  resendOtp(@Body() body: { email?: string }) {
    return this.authService.resendOtp(body);
  }

  @Post('onboarding')
  @HttpCode(HttpStatus.OK)
  onboarding(@Body() body: CompleteProfilePayload) {
    return this.authService.completeOnboarding(body);
  }

  @Post('complete-profile')
  @HttpCode(HttpStatus.OK)
  completeProfile(@Body() body: CompleteProfilePayload) {
    return this.authService.completeOnboarding(body);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(@Body() body: { email: string; password?: string }) {
    return this.authService.login(body);
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  logout() {
    return { success: true, message: 'Đã đăng xuất.' };
  }
}
