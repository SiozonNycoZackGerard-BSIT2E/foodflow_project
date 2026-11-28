import { Exclude } from 'class-transformer';
import { Column, Entity, OneToMany, PrimaryGeneratedColumn } from 'typeorm';
import { Role } from '../common/enums/role.enum';
import { Order } from '../orders/order.entity';

@Entity({ name: 'customer' })
export class Customer {
  @PrimaryGeneratedColumn({ name: 'CustomerID', type: 'int' })
  customerId: number;

  @Column({ name: 'FullName', type: 'varchar', length: 100 })
  fullName: string;

  @Column({ name: 'Email', type: 'varchar', length: 100, unique: true })
  email: string;

  @Exclude({ toPlainOnly: true })
  @Column({ name: 'Password', type: 'varchar', length: 255 })
  password: string;

  @Column({ name: 'PhoneNumber', type: 'varchar', length: 20, nullable: true })
  phoneNumber: string | null;

  @Column({ name: 'Role', type: 'varchar', length: 20, default: Role.Customer })
  role: Role;

  @OneToMany(() => Order, (order) => order.customer)
  orders: Order[];
}
