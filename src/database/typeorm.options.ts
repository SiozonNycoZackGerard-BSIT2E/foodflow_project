import { DataSourceOptions } from 'typeorm';
import { Customer } from '../customers/customer.entity';
import { FoodItem } from '../food-items/food-item.entity';
import { Inventory } from '../inventory/inventory.entity';
import { OrderItem } from '../order-items/order-item.entity';
import { Order } from '../orders/order.entity';

export const ENTITIES = [Customer, FoodItem, Order, OrderItem, Inventory];

export function buildTypeOrmOptions(): DataSourceOptions {
  return {
    type: 'mysql',
    host: process.env.DB_HOST ?? 'localhost',
    port: parseInt(process.env.DB_PORT ?? '3306', 10),
    username: process.env.DB_USERNAME ?? 'root',
    password: process.env.DB_PASSWORD ?? '',
    database: process.env.DB_NAME ?? 'foodflow_db',
    entities: ENTITIES,
    synchronize: (process.env.DB_SYNCHRONIZE ?? 'true') === 'true',
    timezone: 'Z',
    logging: false,
  };
}
