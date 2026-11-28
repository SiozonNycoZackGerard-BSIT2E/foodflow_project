import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { OrderStatus } from '../common/enums/order-status.enum';
import { Role } from '../common/enums/role.enum';
import { AuthUser } from '../common/interfaces/auth-user.interface';
import { FoodItem } from '../food-items/food-item.entity';
import { Inventory } from '../inventory/inventory.entity';
import { Order } from '../orders/order.entity';
import { CreateOrderItemDto } from './dto/create-order-item.dto';
import { UpdateOrderItemDto } from './dto/update-order-item.dto';
import { OrderItem } from './order-item.entity';

@Injectable()
export class OrderItemsService {
  constructor(private readonly dataSource: DataSource) {}

  async findByOrder(orderId: number, user: AuthUser) {
    await this.getAccessibleOrder(this.dataSource.manager, orderId, user);
    const items = await this.dataSource.manager.find(OrderItem, {
      where: { orderId },
      relations: { foodItem: true },
      order: { orderItemId: 'ASC' },
    });
    return { orderId, items };
  }

  async findOne(id: number, user: AuthUser): Promise<OrderItem> {
    const item = await this.dataSource.manager.findOne(OrderItem, {
      where: { orderItemId: id },
      relations: { foodItem: true },
    });
    if (!item) {
      throw new NotFoundException('Order item not found.');
    }
    await this.getAccessibleOrder(this.dataSource.manager, item.orderId, user);
    return item;
  }

  async create(orderId: number, dto: CreateOrderItemDto, user: AuthUser): Promise<OrderItem> {
    this.assertCanSetPrice(dto.unitPrice, user);
    return this.dataSource.transaction(async (manager) => {
      const order = await this.getAccessibleOrder(manager, orderId, user);
      this.assertEditable(order, user);
      const item = await this.addLine(manager, order.orderId, dto.foodItemId, dto.quantity, dto.unitPrice);
      await this.recalculateTotal(manager, order.orderId);
      return item;
    });
  }

  async update(id: number, dto: UpdateOrderItemDto, user: AuthUser): Promise<OrderItem> {
    if (dto.quantity === undefined && dto.unitPrice === undefined) {
      throw new BadRequestException('Provide quantity and/or unitPrice to update.');
    }
    this.assertCanSetPrice(dto.unitPrice, user);
    return this.dataSource.transaction(async (manager) => {
      const item = await manager.findOne(OrderItem, { where: { orderItemId: id } });
      if (!item) {
        throw new NotFoundException('Order item not found.');
      }
      const order = await this.getAccessibleOrder(manager, item.orderId, user);
      this.assertEditable(order, user);
      if (dto.quantity !== undefined && dto.quantity !== item.quantity) {
        await this.adjustStock(manager, item.foodItemId, item.quantity - dto.quantity);
        item.quantity = dto.quantity;
      }
      if (dto.unitPrice !== undefined) {
        item.unitPrice = dto.unitPrice;
      }
      const saved = await manager.save(item);
      await this.recalculateTotal(manager, order.orderId);
      return saved;
    });
  }

  async remove(id: number, user: AuthUser): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const item = await manager.findOne(OrderItem, { where: { orderItemId: id } });
      if (!item) {
        throw new NotFoundException('Order item not found.');
      }
      const order = await this.getAccessibleOrder(manager, item.orderId, user);
      this.assertEditable(order, user);
      await this.adjustStock(manager, item.foodItemId, item.quantity);
      await manager.remove(item);
      await this.recalculateTotal(manager, order.orderId);
    });
  }

  async addLine(
    manager: EntityManager,
    orderId: number,
    foodItemId: number,
    quantity: number,
    unitPrice?: number,
  ): Promise<OrderItem> {
    const foodItem = await manager.findOne(FoodItem, { where: { foodItemId } });
    if (!foodItem) {
      throw new NotFoundException(`Food item ${foodItemId} not found.`);
    }
    if (!foodItem.availability) {
      throw new BadRequestException(`${foodItem.foodName} is currently not available for ordering.`);
    }
    await this.adjustStock(manager, foodItemId, -quantity);
    const line = manager.create(OrderItem, {
      orderId,
      foodItemId,
      quantity,
      unitPrice: unitPrice ?? foodItem.price,
    });
    const saved = await manager.save(line);
    saved.foodItem = foodItem;
    return saved;
  }

  async adjustStock(manager: EntityManager, foodItemId: number, delta: number): Promise<void> {
    if (delta === 0) return;
    const inventory = await manager.findOne(Inventory, {
      where: { foodItemId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!inventory) {
      throw new ConflictException(`No inventory record exists for food item ${foodItemId}.`);
    }
    const next = inventory.stockQuantity + delta;
    if (next < 0) {
      throw new ConflictException(
        `Insufficient stock for food item ${foodItemId}. Available: ${inventory.stockQuantity}, requested: ${-delta}.`,
      );
    }
    inventory.stockQuantity = next;
    inventory.lastUpdated = new Date();
    await manager.save(inventory);
  }

  async restoreOrderStock(manager: EntityManager, orderId: number): Promise<void> {
    const items = await manager.find(OrderItem, { where: { orderId } });
    for (const item of items) {
      await this.adjustStock(manager, item.foodItemId, item.quantity);
    }
  }

  async recalculateTotal(manager: EntityManager, orderId: number): Promise<number> {
    const result = await manager
      .createQueryBuilder(OrderItem, 'oi')
      .select('COALESCE(SUM(oi.quantity * oi.unitPrice), 0)', 'total')
      .where('oi.orderId = :orderId', { orderId })
      .getRawOne<{ total: string }>();
    const total = Math.round(parseFloat(result?.total ?? '0') * 100) / 100;
    await manager.update(Order, { orderId }, { totalAmount: total });
    return total;
  }

  async getAccessibleOrder(manager: EntityManager, orderId: number, user: AuthUser): Promise<Order> {
    const order = await manager.findOne(Order, { where: { orderId } });
    if (!order) {
      throw new NotFoundException('Order not found.');
    }
    if (user.role === Role.Customer && order.customerId !== user.customerId) {
      throw new ForbiddenException('You can only access your own orders.');
    }
    return order;
  }

  private assertEditable(order: Order, user: AuthUser): void {
    const allowed =
      user.role === Role.Customer
        ? [OrderStatus.Pending]
        : [OrderStatus.Pending, OrderStatus.Preparing];
    if (!allowed.includes(order.orderStatus)) {
      throw new ConflictException(`Items cannot be changed while the order is ${order.orderStatus}.`);
    }
  }

  private assertCanSetPrice(unitPrice: number | undefined, user: AuthUser): void {
    if (unitPrice !== undefined && user.role === Role.Customer) {
      throw new ForbiddenException('Only staff or admin can set a custom unit price.');
    }
  }
}
