import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { Repository } from 'typeorm';
import { BCRYPT_ROUNDS } from '../auth/auth.service';
import { PaginationQueryDto, paginate } from '../common/dto/pagination-query.dto';
import { Role } from '../common/enums/role.enum';
import { AuthUser } from '../common/interfaces/auth-user.interface';
import { Order } from '../orders/order.entity';
import { Customer } from './customer.entity';
import { CustomerQueryDto } from './dto/customer-query.dto';
import { UpdateCustomerDto } from './dto/update-customer.dto';

@Injectable()
export class CustomersService {
  constructor(
    @InjectRepository(Customer) private readonly customers: Repository<Customer>,
    @InjectRepository(Order) private readonly orders: Repository<Order>,
  ) {}

  async findAll(query: CustomerQueryDto) {
    const qb = this.customers.createQueryBuilder('c').orderBy('c.customerId', 'ASC');
    if (query.search) {
      qb.andWhere('(c.fullName LIKE :search OR c.email LIKE :search)', { search: `%${query.search}%` });
    }
    if (query.role) {
      qb.andWhere('c.role = :role', { role: query.role });
    }
    const [items, total] = await qb
      .skip((query.page - 1) * query.pageSize)
      .take(query.pageSize)
      .getManyAndCount();
    return paginate(items, total, query);
  }

  async findOne(id: number, user: AuthUser): Promise<Customer> {
    this.assertCanView(id, user);
    return this.getOrFail(id);
  }

  async update(id: number, dto: UpdateCustomerDto, user: AuthUser): Promise<Customer> {
    const isAdmin = user.role === Role.Admin;
    if (!isAdmin && user.customerId !== id) {
      throw new ForbiddenException('You can only update your own account.');
    }
    if (dto.role !== undefined && !isAdmin) {
      throw new ForbiddenException('Only an admin can change account roles.');
    }
    const customer = await this.getOrFail(id);
    if (dto.email && dto.email !== customer.email) {
      const taken = await this.customers.findOne({ where: { email: dto.email } });
      if (taken) {
        throw new ConflictException('An account with this email already exists.');
      }
      customer.email = dto.email;
    }
    if (dto.fullName !== undefined) customer.fullName = dto.fullName;
    if (dto.phoneNumber !== undefined) customer.phoneNumber = dto.phoneNumber;
    if (dto.role !== undefined) customer.role = dto.role;
    if (dto.password !== undefined) customer.password = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);
    return this.customers.save(customer);
  }

  async remove(id: number, user: AuthUser): Promise<void> {
    if (user.customerId === id) {
      throw new ConflictException('You cannot delete your own account while logged in.');
    }
    const customer = await this.getOrFail(id);
    const orderCount = await this.orders.count({ where: { customerId: id } });
    if (orderCount > 0) {
      throw new ConflictException('Customer has existing orders and cannot be deleted.');
    }
    await this.customers.remove(customer);
  }

  async findOrders(id: number, query: PaginationQueryDto, user: AuthUser) {
    this.assertCanView(id, user);
    await this.getOrFail(id);
    const [items, total] = await this.orders.findAndCount({
      where: { customerId: id },
      order: { orderDate: 'DESC', orderId: 'DESC' },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    });
    return paginate(items, total, query);
  }

  private assertCanView(id: number, user: AuthUser): void {
    if (user.role === Role.Customer && user.customerId !== id) {
      throw new ForbiddenException('You can only access your own account.');
    }
  }

  private async getOrFail(id: number): Promise<Customer> {
    const customer = await this.customers.findOne({ where: { customerId: id } });
    if (!customer) {
      throw new NotFoundException('Customer not found.');
    }
    return customer;
  }
}
