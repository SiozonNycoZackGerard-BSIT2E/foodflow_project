import { Column, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { DecimalTransformer } from '../common/transformers/decimal.transformer';
import { FoodItem } from '../food-items/food-item.entity';
import { Order } from '../orders/order.entity';

@Entity({ name: 'orderitem' })
export class OrderItem {
  @PrimaryGeneratedColumn({ name: 'OrderItemID', type: 'int' })
  orderItemId: number;

  @Column({ name: 'OrderID', type: 'int' })
  orderId: number;

  @Column({ name: 'FoodItemID', type: 'int' })
  foodItemId: number;

  @Column({ name: 'Quantity', type: 'int' })
  quantity: number;

  @Column({ name: 'UnitPrice', type: 'decimal', precision: 10, scale: 2, transformer: DecimalTransformer })
  unitPrice: number;

  @ManyToOne(() => Order, (order) => order.orderItems, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'OrderID' })
  order: Order;

  @ManyToOne(() => FoodItem, (foodItem) => foodItem.orderItems, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'FoodItemID' })
  foodItem: FoodItem;
}
