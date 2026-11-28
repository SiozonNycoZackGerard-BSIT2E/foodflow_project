import { Column, Entity, JoinColumn, OneToOne, PrimaryGeneratedColumn } from 'typeorm';
import { FoodItem } from '../food-items/food-item.entity';

@Entity({ name: 'inventory' })
export class Inventory {
  @PrimaryGeneratedColumn({ name: 'InventoryID', type: 'int' })
  inventoryId: number;

  @Column({ name: 'FoodItemID', type: 'int', unique: true })
  foodItemId: number;

  @Column({ name: 'StockQuantity', type: 'int', default: 0 })
  stockQuantity: number;

  @Column({ name: 'ReorderLevel', type: 'int', default: 10 })
  reorderLevel: number;

  @Column({ name: 'LastUpdated', type: 'datetime' })
  lastUpdated: Date;

  @OneToOne(() => FoodItem, (foodItem) => foodItem.inventory, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'FoodItemID' })
  foodItem: FoodItem;
}
