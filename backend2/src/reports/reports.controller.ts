import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CreateReportPayload, ReportsService } from './reports.service';

@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Post()
  create(
    @Headers('x-user-id') userIdHeader: string | undefined,
    @Body() body: CreateReportPayload,
  ) {
    return this.reportsService.createReport(userIdHeader ?? null, body);
  }

  @Get('admin')
  listForAdmin(@Query('status') status?: string) {
    return this.reportsService.listReports(status);
  }

  @Patch('admin/:id/handle')
  handle(
    @Param('id') id: string,
    @Headers('x-user-id') handlerIdHeader: string | undefined,
    @Body()
    body: {
      status?: 'reviewed' | 'resolved' | 'dismissed';
      action?: string | null;
      handle_note?: string | null;
    },
  ) {
    return this.reportsService.handleReport(id, handlerIdHeader ?? null, body);
  }
}
