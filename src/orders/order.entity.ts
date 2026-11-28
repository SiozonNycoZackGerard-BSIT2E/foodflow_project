import { Column, Entity, JoinColumn, ManyToOne, OneToMany, PrimaryGeneratedColumn } from 'typeorm';
import { OrderStatus } from '../common/enums/order-status.enum';
import { DecimalTransformer } from '../common/transformers/decimal.transformer';
import { Customer } from '../customers/customer.entity';
import { OrderItem } from '../order-items/order-item.entity';

@Entity({ name: 'orders' })
export class Order {
  @PrimaryGeneratedColumn({ name: 'OrderID', type: 'int' })
  orderId: number;

  @Column({ name: 'CustomerID', type: 'int' })
  customerId: number;

  @Column({ name: 'OrderDate', type: 'datetime' })
  orderDate: Date;

  @Column({ name: 'OrderStatus', type: 'varchar', length: 20, default: OrderStatus.Pending })
  orderStatus: OrderStatus;

  @Column({
    name: 'TotalAmount',
    type: 'decimal',
    precision: 10,
    scale: 2,
    default: 0,
    transformer: DecimalTransformer,
  })
  totalAmount: number;

  @ManyToOne(() => Customer, (customer) => customer.orders, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'CustomerID' })
  customer: Customer;

  @OneToMany(() => OrderItem, (orderItem) => orderItem.order)
  orderItems: OrderItem[];
}
