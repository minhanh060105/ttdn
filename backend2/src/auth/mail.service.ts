import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private transporter: nodemailer.Transporter | null = null;
  private smtpFrom = '';

  constructor(private readonly config: ConfigService) {
    const user = (this.config.get<string>('SMTP_USER') || process.env.SMTP_USER || '').trim();
    const pass = (this.config.get<string>('SMTP_PASS') || process.env.SMTP_PASS || '')
      .replace(/\s+/g, '')
      .trim();
    const host = (this.config.get<string>('SMTP_HOST') || process.env.SMTP_HOST || 'smtp.gmail.com').trim();
    const port = Number(this.config.get<string>('SMTP_PORT') || process.env.SMTP_PORT || 465);
    const secure =
      String(this.config.get<string>('SMTP_SECURE') ?? process.env.SMTP_SECURE ?? 'true') === 'true';

    this.smtpFrom = (this.config.get<string>('SMTP_FROM') || process.env.SMTP_FROM || user).trim();

    if (user && pass) {
      this.transporter = nodemailer.createTransport({
        host,
        port,
        secure,
        auth: { user, pass },
      });
    } else {
      this.logger.warn('Thiếu SMTP_USER/SMTP_PASS — chuyển sang log OTP ra console.');
    }
  }

  async sendOtpEmail(to: string, otp: string): Promise<{ sent: boolean; error?: string }> {
    if (!this.transporter) {
      this.logger.log(`[OTP DEV] ${to} -> ${otp}`);
      return { sent: false, error: 'SMTP_NOT_CONFIGURED' };
    }

    try {
      await this.transporter.sendMail({
        from: this.smtpFrom,
        to,
        subject: `${otp} là mã xác nhận tài khoản Substack của bạn`,
        text: `Mã xác nhận (OTP) của bạn là: ${otp}. Có hiệu lực trong 10 phút.`,
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; background: #181818; color: #f3f4f6; border-radius: 12px;">
            <h2 style="margin: 0 0 12px; color: #ff6719;">Xác thực địa chỉ email</h2>
            <p style="font-size: 14px; color: #d1d5db;">Mã xác nhận (OTP) của bạn là:</p>
            <div style="font-size: 28px; font-weight: bold; letter-spacing: 8px; text-align: center; padding: 16px; margin: 16px 0; background: #121212; border: 1px solid #2a2a2a; border-radius: 8px; color: #ffffff;">
              ${otp}
            </div>
            <p style="font-size: 12px; color: #9ca3af;">Hiệu lực trong <strong>10 phút</strong>.</p>
          </div>
        `,
      });
      return { sent: true };
    } catch (err: any) {
      const msg = err?.message || String(err);
      this.logger.error(`Gửi OTP thất bại tới ${to} (${msg}). [OTP FALLBACK]: ${otp}`);
      return { sent: false, error: msg };
    }
  }
}
