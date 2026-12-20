import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Req,
  ForbiddenException,
} from '@nestjs/common';
import { CategoriesService } from './categories.service';
import { CreateCategoryDto, UpdateCategoryDto } from './dto/category.dto';

@Controller('api/categories')
export class CategoriesController {
  constructor(private readonly categoriesService: CategoriesService) {}

  private assertAdmin(req: any) {
    const role = String(req?.user?.role || req?.headers?.['x-user-role'] || '').toLowerCase();
    if (role !== 'admin') {
      throw new ForbiddenException('Chỉ Admin mới có quyền quản lý danh mục');
    }
  }

  @Get()
  findAll() {
    return this.categoriesService.findAll();
  }

  @Post()
  create(@Req() req: any, @Body() dto: CreateCategoryDto) {
    this.assertAdmin(req);
    return this.categoriesService.create(dto);
  }

  @Patch(':id')
  update(
    @Req() req: any,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateCategoryDto,
  ) {
    this.assertAdmin(req);
    return this.categoriesService.update(id, dto);
  }

  @Delete(':id')
  remove(@Req() req: any, @Param('id', ParseIntPipe) id: number) {
    this.assertAdmin(req);
    return this.categoriesService.remove(id);
  }
}
