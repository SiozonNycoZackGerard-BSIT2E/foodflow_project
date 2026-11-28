import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { paginate } from '../common/dto/pagination-query.dto';
import { ORDER_STATUS_TRANSITIONS, OrderStatus } from '../common/enums/order-status.enum';
import { Role } from '../common/enums/role.enum';
import { AuthUser } from '../common/interfaces/auth-user.interface';
import { Customer } from '../customers/customer.entity';
import { OrderItemsService } from '../order-items/order-items.service';
import { CreateOrderDto } from './dto/create-order.dto';
import { OrderQueryDto } from './dto/order-query.dto';
import { UpdateOrderDto } from './dto/update-order.dto';
import { Order } from './order.entity';

@Injectable()
export class OrdersService {
  constructor(
    @InjectRepository(Order) private readonly orders: Repository<Order>,
    private readonly orderItemsService: OrderItemsService,
    private readonly dataSource: DataSource,
  ) {}

  async findAll(query: OrderQueryDto, user: AuthUser) {
    let customerId = query.customerId;
    if (user.role === Role.Customer) {
      if (customerId !== undefined && customerId !== user.customerId) {
        throw new ForbiddenException('You can only view your own orders.');
      }
      customerId = user.customerId;
    }
    const where: Partial<Pick<Order, 'customerId' | 'orderStatus'>> = {};
    if (customerId !== undefined) where.customerId = customerId;
    if (query.status) where.orderStatus = query.status;
    const [items, total] = await this.orders.findAndCount({
      where,
      order: { orderDate: 'DESC', orderId: 'DESC' },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    });
    return paginate(items, total, query);
  }

  async findOne(id: number, user: AuthUser): Promise<Order> {
    await this.orderItemsService.getAccessibleOrder(this.dataSource.manager, id, user);
    const order = await this.orders.findOne({
      where: { orderId: id },
      relations: { orderItems: { foodItem: true } },
      order: { orderItems: { orderItemId: 'ASC' } },
    });
    return order as Order;
  }

  async create(dto: CreateOrderDto, user: AuthUser): Promise<Order> {
    let customerId: number;
    if (user.role === Role.Customer) {
      if (dto.customerId !== undefined && dto.customerId !== user.customerId) {
        throw new ForbiddenException('Customers can only place orders for themselves.');
      }
      customerId = user.customerId;
    } else {
      if (dto.customerId === undefined) {
        throw new BadRequestException('customerId is required when staff or admin create an order.');
      }
      customerId = dto.customerId;
    }
    if (user.role === Role.Customer) {
      for (const line of dto.items ?? []) {
        if (line.unitPrice !== undefined) {
          throw new ForbiddenException('Only staff or admin can set a custom unit price.');
        }
      }
    }

    const orderId = await this.dataSource.transaction(async (manager) => {
      const customer = await manager.findOne(Customer, { where: { customerId } });
      if (!customer) {
        throw new NotFoundException('Customer not found.');
      }
      const order = await manager.save(
        manager.create(Order, {
          customerId,
          orderDate: dto.orderDate ? new Date(dto.orderDate) : new Date(),
          orderStatus: OrderStatus.Pending,
          totalAmount: 0,
        }),
      );
      for (const line of dto.items ?? []) {
        await this.orderItemsService.addLine(manager, order.orderId, line.foodItemId, line.quantity, line.unitPrice);
      }
      await this.orderItemsService.recalculateTotal(manager, order.orderId);
      return order.orderId;
    });
    return this.findOne(orderId, user);
  }

  async updateStatus(id: number, dto: UpdateOrderDto, user: AuthUser): Promise<Order> {
    await this.dataSource.transaction(async (manager) => {
      const order = await this.orderItemsService.getAccessibleOrder(manager, id, user);
      if (user.role === Role.Customer && dto.orderStatus !== OrderStatus.Cancelled) {
        throw new ForbiddenException('Customers can only cancel their own orders.');
      }
      if (order.orderStatus === dto.orderStatus) {
        throw new BadRequestException(`Order is already ${order.orderStatus}.`);
      }
      const allowed = ORDER_STATUS_TRANSITIONS[order.orderStatus];
      if (!allowed.includes(dto.orderStatus)) {
        throw new BadRequestException(
          `Cannot change order status from ${order.orderStatus} to ${dto.orderStatus}.`,
        );
      }
      if (user.role === Role.Customer && order.orderStatus !== OrderStatus.Pending) {
        throw new ConflictException('Only pending orders can be cancelled by the customer.');
      }
      if (dto.orderStatus === OrderStatus.Cancelled) {
        await this.orderItemsService.restoreOrderStock(manager, id);
      }
      await manager.update(Order, { orderId: id }, { orderStatus: dto.orderStatus });
    });
    return this.findOne(id, user);
  }

  async remove(id: number, user: AuthUser): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const order = await this.orderItemsService.getAccessibleOrder(manager, id, user);
      if (user.role === Role.Customer && order.orderStatus !== OrderStatus.Pending) {
        throw new ConflictException('Only pending orders can be deleted by the customer.');
      }
      if (order.orderStatus !== OrderStatus.Completed && order.orderStatus !== OrderStatus.Cancelled) {
        await this.orderItemsService.restoreOrderStock(manager, id);
      }
      await manager.delete(Order, { orderId: id });
    });
  }
}
