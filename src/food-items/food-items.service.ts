import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Not, Repository } from 'typeorm';
import { paginate } from '../common/dto/pagination-query.dto';
import { Inventory } from '../inventory/inventory.entity';
import { OrderItem } from '../order-items/order-item.entity';
import { CreateFoodItemDto } from './dto/create-food-item.dto';
import { FoodItemQueryDto } from './dto/food-item-query.dto';
import { ReplaceFoodItemDto } from './dto/replace-food-item.dto';
import { UpdateFoodItemDto } from './dto/update-food-item.dto';
import { FoodItem } from './food-item.entity';

@Injectable()
export class FoodItemsService {
  constructor(
    @InjectRepository(FoodItem) private readonly foodItems: Repository<FoodItem>,
    @InjectRepository(OrderItem) private readonly orderItems: Repository<OrderItem>,
    private readonly dataSource: DataSource,
  ) {}

  async findAll(query: FoodItemQueryDto) {
    const qb = this.foodItems.createQueryBuilder('f').orderBy('f.foodItemId', 'ASC');
    if (query.category) {
      qb.andWhere('f.category = :category', { category: query.category });
    }
    if (query.availability !== undefined) {
      qb.andWhere('f.availability = :availability', { availability: query.availability });
    }
    if (query.search) {
      qb.andWhere('f.foodName LIKE :search', { search: `%${query.search}%` });
    }
    const [items, total] = await qb
      .skip((query.page - 1) * query.pageSize)
      .take(query.pageSize)
      .getManyAndCount();
    return paginate(items, total, query);
  }

  async findOne(id: number): Promise<FoodItem> {
    const item = await this.foodItems.findOne({ where: { foodItemId: id } });
    if (!item) {
      throw new NotFoundException('Food item not found.');
    }
    return item;
  }

  async create(dto: CreateFoodItemDto): Promise<FoodItem> {
    await this.assertNameAvailable(dto.foodName);
    return this.dataSource.transaction(async (manager) => {
      const item = await manager.save(
        manager.create(FoodItem, {
          foodName: dto.foodName,
          category: dto.category,
          price: dto.price,
          availability: dto.availability ?? true,
        }),
      );
      const inventory = await manager.save(
        manager.create(Inventory, {
          foodItemId: item.foodItemId,
          stockQuantity: dto.stockQuantity ?? 0,
          reorderLevel: dto.reorderLevel ?? 10,
          lastUpdated: new Date(),
        }),
      );
      item.inventory = inventory;
      return item;
    });
  }

  async replace(id: number, dto: ReplaceFoodItemDto): Promise<FoodItem> {
    const item = await this.findOne(id);
    await this.assertNameAvailable(dto.foodName, id);
    Object.assign(item, {
      foodName: dto.foodName,
      category: dto.category,
      price: dto.price,
      availability: dto.availability,
    });
    return this.foodItems.save(item);
  }

  async update(id: number, dto: UpdateFoodItemDto): Promise<FoodItem> {
    const item = await this.findOne(id);
    if (dto.foodName !== undefined) {
      await this.assertNameAvailable(dto.foodName, id);
      item.foodName = dto.foodName;
    }
    if (dto.category !== undefined) item.category = dto.category;
    if (dto.price !== undefined) item.price = dto.price;
    if (dto.availability !== undefined) item.availability = dto.availability;
    return this.foodItems.save(item);
  }

  async remove(id: number): Promise<void> {
    const item = await this.findOne(id);
    const references = await this.orderItems.count({ where: { foodItemId: id } });
    if (references > 0) {
      throw new ConflictException(
        'Food item is referenced by existing order items and cannot be deleted. Set availability to false instead.',
      );
    }
    await this.foodItems.remove(item);
  }

  private async assertNameAvailable(foodName: string, excludeId?: number): Promise<void> {
    const where = excludeId ? { foodName, foodItemId: Not(excludeId) } : { foodName };
    const existing = await this.foodItems.findOne({ where });
    if (existing) {
      throw new ConflictException('A food item with this name already exists.');
    }
  }
}
