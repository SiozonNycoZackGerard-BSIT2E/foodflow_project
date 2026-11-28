import 'reflect-metadata';
import 'dotenv/config';
import * as bcrypt from 'bcryptjs';
import * as mysql from 'mysql2/promise';
import { DataSource } from 'typeorm';
import { OrderStatus } from '../common/enums/order-status.enum';
import { Role } from '../common/enums/role.enum';
import { Customer } from '../customers/customer.entity';
import { FoodItem } from '../food-items/food-item.entity';
import { Inventory } from '../inventory/inventory.entity';
import { OrderItem } from '../order-items/order-item.entity';
import { Order } from '../orders/order.entity';
import { buildTypeOrmOptions } from './typeorm.options';

const ACCOUNTS = [
  { fullName: 'FoodFlow Admin', email: 'admin@foodflow.com', password: 'Admin@123', phoneNumber: '09170000001', role: Role.Admin },
  { fullName: 'Kitchen Staff', email: 'staff@foodflow.com', password: 'Staff@123', phoneNumber: '09170000002', role: Role.Staff },
  { fullName: 'Alex Santos', email: 'alex@example.com', password: 'Customer@123', phoneNumber: '09171234567', role: Role.Customer },
  { fullName: 'Maria Reyes', email: 'maria@example.com', password: 'Customer@123', phoneNumber: '09181234567', role: Role.Customer },
  { fullName: 'Juan Dela Cruz', email: 'juan@example.com', password: 'Customer@123', phoneNumber: '09191234567', role: Role.Customer },
];

const MENU = [
  { foodName: 'Chicken Rice', category: 'Meals', price: 120, availability: true, stock: 50, reorder: 10 },
  { foodName: 'Pancit Canton', category: 'Meals', price: 95, availability: true, stock: 40, reorder: 10 },
  { foodName: 'Pork Adobo', category: 'Meals', price: 135, availability: true, stock: 30, reorder: 8 },
  { foodName: 'Beef Tapa', category: 'Meals', price: 140, availability: true, stock: 25, reorder: 8 },
  { foodName: 'Sinigang na Baboy', category: 'Meals', price: 150, availability: true, stock: 6, reorder: 8 },
  { foodName: 'Lumpiang Shanghai', category: 'Snacks', price: 70, availability: true, stock: 60, reorder: 15 },
  { foodName: 'Turon', category: 'Desserts', price: 30, availability: true, stock: 45, reorder: 10 },
  { foodName: 'Halo-Halo', category: 'Desserts', price: 85, availability: false, stock: 0, reorder: 10 },
  { foodName: 'Iced Tea', category: 'Drinks', price: 35, availability: true, stock: 100, reorder: 20 },
  { foodName: 'Calamansi Juice', category: 'Drinks', price: 40, availability: true, stock: 12, reorder: 15 },
  { foodName: 'Bottled Water', category: 'Drinks', price: 20, availability: true, stock: 120, reorder: 30 },
];

const ORDERS: {
  customerEmail: string;
  daysAgo: number;
  status: OrderStatus;
  items: { foodName: string; quantity: number }[];
}[] = [
  { customerEmail: 'alex@example.com', daysAgo: 6, status: OrderStatus.Completed, items: [{ foodName: 'Chicken Rice', quantity: 1 }, { foodName: 'Iced Tea', quantity: 1 }] },
  { customerEmail: 'alex@example.com', daysAgo: 0, status: OrderStatus.Pending, items: [{ foodName: 'Pork Adobo', quantity: 2 }, { foodName: 'Bottled Water', quantity: 2 }] },
  { customerEmail: 'maria@example.com', daysAgo: 3, status: OrderStatus.Completed, items: [{ foodName: 'Pancit Canton', quantity: 2 }, { foodName: 'Lumpiang Shanghai', quantity: 1 }, { foodName: 'Calamansi Juice', quantity: 2 }] },
  { customerEmail: 'maria@example.com', daysAgo: 0, status: OrderStatus.Preparing, items: [{ foodName: 'Beef Tapa', quantity: 1 }, { foodName: 'Turon', quantity: 3 }] },
  { customerEmail: 'juan@example.com', daysAgo: 2, status: OrderStatus.Cancelled, items: [{ foodName: 'Sinigang na Baboy', quantity: 1 }] },
  { customerEmail: 'juan@example.com', daysAgo: 0, status: OrderStatus.Ready, items: [{ foodName: 'Chicken Rice', quantity: 2 }, { foodName: 'Iced Tea', quantity: 2 }] },
];

async function ensureDatabase(): Promise<void> {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST ?? 'localhost',
    port: parseInt(process.env.DB_PORT ?? '3306', 10),
    user: process.env.DB_USERNAME ?? 'root',
    password: process.env.DB_PASSWORD ?? '',
  });
  const dbName = process.env.DB_NAME ?? 'foodflow_db';
  await connection.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  await connection.end();
}

const CHECK_CONSTRAINTS = [
  { table: 'fooditem', name: 'CHK_FoodItem_Price', expression: '`Price` >= 0' },
  { table: 'orders', name: 'CHK_Orders_TotalAmount', expression: '`TotalAmount` >= 0' },
  { table: 'orderitem', name: 'CHK_OrderItem_Quantity', expression: '`Quantity` > 0' },
  { table: 'orderitem', name: 'CHK_OrderItem_UnitPrice', expression: '`UnitPrice` >= 0' },
  { table: 'inventory', name: 'CHK_Inventory_StockQuantity', expression: '`StockQuantity` >= 0' },
  { table: 'inventory', name: 'CHK_Inventory_ReorderLevel', expression: '`ReorderLevel` >= 0' },
];

async function applyCheckConstraints(dataSource: DataSource): Promise<void> {
  for (const check of CHECK_CONSTRAINTS) {
    await dataSource.query(
      `ALTER TABLE \`${check.table}\` ADD CONSTRAINT \`${check.name}\` CHECK (${check.expression})`,
    );
  }
}

async function seed(): Promise<void> {
  await ensureDatabase();
  const dataSource = new DataSource({ ...buildTypeOrmOptions(), synchronize: false });
  await dataSource.initialize();
  console.log('Connected. Rebuilding tables...');
  await dataSource.synchronize(true);
  await applyCheckConstraints(dataSource);

  await dataSource.transaction(async (manager) => {
    const accounts = new Map<string, Customer>();
    for (const account of ACCOUNTS) {
      const saved = await manager.save(
        manager.create(Customer, {
          fullName: account.fullName,
          email: account.email,
          password: await bcrypt.hash(account.password, 10),
          phoneNumber: account.phoneNumber,
          role: account.role,
        }),
      );
      accounts.set(saved.email, saved);
    }

    const foods = new Map<string, FoodItem>();
    const consumed = new Map<string, number>();
    for (const item of MENU) {
      const saved = await manager.save(
        manager.create(FoodItem, {
          foodName: item.foodName,
          category: item.category,
          price: item.price,
          availability: item.availability,
        }),
      );
      foods.set(saved.foodName, saved);
      consumed.set(saved.foodName, 0);
    }

    for (const entry of ORDERS) {
      const orderDate = new Date();
      orderDate.setDate(orderDate.getDate() - entry.daysAgo);
      const lines = entry.items.map((line) => {
        const food = foods.get(line.foodName) as FoodItem;
        return { food, quantity: line.quantity };
      });
      const totalAmount = lines.reduce((sum, line) => sum + line.food.price * line.quantity, 0);
      const order = await manager.save(
        manager.create(Order, {
          customerId: (accounts.get(entry.customerEmail) as Customer).customerId,
          orderDate,
          orderStatus: entry.status,
          totalAmount,
        }),
      );
      for (const line of lines) {
        await manager.save(
          manager.create(OrderItem, {
            orderId: order.orderId,
            foodItemId: line.food.foodItemId,
            quantity: line.quantity,
            unitPrice: line.food.price,
          }),
        );
        if (entry.status !== OrderStatus.Cancelled) {
          consumed.set(line.food.foodName, (consumed.get(line.food.foodName) ?? 0) + line.quantity);
        }
      }
    }

    for (const item of MENU) {
      const food = foods.get(item.foodName) as FoodItem;
      await manager.save(
        manager.create(Inventory, {
          foodItemId: food.foodItemId,
          stockQuantity: Math.max(item.stock - (consumed.get(item.foodName) ?? 0), 0),
          reorderLevel: item.reorder,
          lastUpdated: new Date(),
        }),
      );
    }
  });

  console.log('Seed complete.');
  console.table(ACCOUNTS.map(({ email, password, role }) => ({ email, password, role })));
  console.log(`Food items: ${MENU.length} | Orders: ${ORDERS.length}`);
  await dataSource.destroy();
}

seed().catch((error) => {
  console.error('Seeding failed:', error);
  process.exit(1);
});
