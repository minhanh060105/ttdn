import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CreateReportPayload, ReportsService } from './reports.service';
import { CurrentUser, JwtAuthGuard, Roles, RolesGuard, type AuthenticatedActor } from '../auth/jwt-auth.guard';

@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Post()
  @UseGuards(JwtAuthGuard)
  create(
    @CurrentUser() actor: AuthenticatedActor,
    @Body() body: CreateReportPayload,
  ) {
    return this.reportsService.createReport(String(actor.id), body);
  }

  @Get('admin')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  listForAdmin(@Query('status') status?: string) {
    return this.reportsService.listReports(status);
  }

  @Patch('admin/:id/handle')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  handle(
    @Param('id') id: string,
    @CurrentUser() actor: AuthenticatedActor,
    @Body()
    body: {
      status?: 'reviewed' | 'resolved' | 'dismissed';
      action?: string | null;
      handle_note?: string | null;
    },
  ) {
    return this.reportsService.handleReport(id, String(actor.id), body);
  }
}
