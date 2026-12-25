import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { NotesService } from './notes.service';
import { CreateNoteDto } from './dto/create-note.dto';
import { CurrentUser, JwtAuthGuard, type AuthenticatedActor } from '../auth/jwt-auth.guard';

@Controller('api/notes')
export class NotesController {
  constructor(private readonly notesService: NotesService) {}

  @Get()
  @UseGuards(JwtAuthGuard)
  async findAll(@CurrentUser() actor: AuthenticatedActor) {
    const data = await this.notesService.findAll(actor.id);
    return { success: true, data };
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
