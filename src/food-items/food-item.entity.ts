import { Column, Entity, OneToMany, OneToOne, PrimaryGeneratedColumn } from 'typeorm';
import { DecimalTransformer } from '../common/transformers/decimal.transformer';
import { Inventory } from '../inventory/inventory.entity';
import { OrderItem } from '../order-items/order-item.entity';

@Entity({ name: 'fooditem' })
export class FoodItem {
  @PrimaryGeneratedColumn({ name: 'FoodItemID', type: 'int' })
  foodItemId: number;

  @Column({ name: 'FoodName', type: 'varchar', length: 100 })
  foodName: string;

  @Column({ name: 'Category', type: 'varchar', length: 50 })
  category: string;

  @Column({ name: 'Price', type: 'decimal', precision: 10, scale: 2, transformer: DecimalTransformer })
  price: number;

  @Column({ name: 'Availability', type: 'boolean', default: true })
  availability: boolean;

  @OneToMany(() => OrderItem, (orderItem) => orderItem.foodItem)
  orderItems: OrderItem[];

  @OneToOne(() => Inventory, (inventory) => inventory.foodItem)
  inventory: Inventory;
}
