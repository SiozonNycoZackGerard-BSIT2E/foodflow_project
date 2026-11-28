import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PaginationQueryDto, paginate } from '../common/dto/pagination-query.dto';
import { UpdateInventoryDto } from './dto/update-inventory.dto';
import { Inventory } from './inventory.entity';

@Injectable()
export class InventoryService {
  constructor(@InjectRepository(Inventory) private readonly inventory: Repository<Inventory>) {}

  async findAll(query: PaginationQueryDto) {
    const [items, total] = await this.inventory.findAndCount({
      relations: { foodItem: true },
      order: { inventoryId: 'ASC' },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    });
    return paginate(items, total, query);
  }

  async findLowStock(query: PaginationQueryDto) {
    const [items, total] = await this.inventory
      .createQueryBuilder('i')
      .leftJoinAndSelect('i.foodItem', 'f')
      .where('i.stockQuantity <= i.reorderLevel')
      .orderBy('i.stockQuantity', 'ASC')
      .skip((query.page - 1) * query.pageSize)
      .take(query.pageSize)
      .getManyAndCount();
    return paginate(items, total, query);
  }

  async findOne(id: number): Promise<Inventory> {
    const record = await this.inventory.findOne({
      where: { inventoryId: id },
      relations: { foodItem: true },
    });
    if (!record) {
      throw new NotFoundException('Inventory record not found.');
    }
    return record;
  }

  async update(id: number, dto: UpdateInventoryDto): Promise<Inventory> {
    if (dto.stockQuantity === undefined && dto.reorderLevel === undefined) {
      throw new BadRequestException('Provide stockQuantity and/or reorderLevel to update.');
    }
    const record = await this.findOne(id);
    if (dto.stockQuantity !== undefined) record.stockQuantity = dto.stockQuantity;
    if (dto.reorderLevel !== undefined) record.reorderLevel = dto.reorderLevel;
    record.lastUpdated = new Date();
    return this.inventory.save(record);
  }
}
