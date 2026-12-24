import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { NotesService } from './notes.service';
import { CreateNoteDto } from './dto/create-note.dto';

@Controller('api/notes')
export class NotesController {
  constructor(private readonly notesService: NotesService) {}

  @Get()
  async findAll(@Query('authorId') authorId?: string) {
    const parsedId = authorId ? Number(authorId) : undefined;
    const data = await this.notesService.findAll(
      Number.isFinite(parsedId) ? parsedId : undefined,
    );
    return { success: true, data };
  }

  @Post()
  async create(
    @Body() dto: CreateNoteDto,
    @Req() req: any,
    @Headers('x-user-id') headerUserId?: string,
  ) {
    const userId = Number(req?.user?.id ?? req?.user?.sub ?? headerUserId);
    if (!Number.isFinite(userId) || userId <= 0) {
      throw new BadRequestException('Thiếu thông tin tác giả.');
    }
    const data = await this.notesService.create(userId, dto);
    return { success: true, data };
  }

  @Delete(':id')
  async remove(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: any,
    @Headers('x-user-id') headerUserId?: string,
  ) {
    const userId = Number(req?.user?.id ?? req?.user?.sub ?? headerUserId);
    if (!Number.isFinite(userId) || userId <= 0) {
      throw new BadRequestException('Thiếu thông tin người dùng.');
    }
    const data = await this.notesService.remove(id, userId);
    return { success: true, data };
  }
}
