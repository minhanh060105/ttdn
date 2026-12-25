import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Query,
  Post,
  UseGuards,
} from '@nestjs/common';
import { NotesService } from './notes.service';
import { CreateNoteDto } from './dto/create-note.dto';
import { CurrentUser, JwtAuthGuard, OptionalJwtAuthGuard, type AuthenticatedActor } from '../auth/jwt-auth.guard';
import { UpdateNoteDto } from './dto/update-note.dto';

@Controller('api/notes')
export class NotesController {
  constructor(private readonly notesService: NotesService) {}

  @Get()
  @UseGuards(OptionalJwtAuthGuard)
  async findAll(
    @Query('authorId') authorIdRaw?: string,
    @Query('page') pageRaw?: string,
    @Query('pageSize') pageSizeRaw?: string,
  ) {
    const authorId = authorIdRaw === undefined ? undefined : Number(authorIdRaw);
    if (authorIdRaw !== undefined && (!Number.isSafeInteger(authorId) || authorId! <= 0)) {
      throw new BadRequestException('authorId không hợp lệ.');
    }
    const page = Math.max(1, Number(pageRaw) || 1);
    const pageSize = Math.min(50, Math.max(1, Number(pageSizeRaw) || 20));
    const result = await this.notesService.findAll(authorId, page, pageSize);
    return { success: true, data: result.items, meta: { total: result.total, page: result.page, page_size: result.page_size } };
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  async create(
    @Body() dto: CreateNoteDto,
    @CurrentUser() actor: AuthenticatedActor,
  ) {
    const data = await this.notesService.create(actor.id, dto);
    return { success: true, data };
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard)
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateNoteDto,
    @CurrentUser() actor: AuthenticatedActor,
  ) {
    return { success: true, data: await this.notesService.update(id, actor.id, dto) };
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  async remove(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: AuthenticatedActor,
  ) {
    const data = await this.notesService.remove(id, actor.id);
    return { success: true, data };
  }
}
