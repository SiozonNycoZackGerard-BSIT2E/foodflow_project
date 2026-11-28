import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { Repository } from 'typeorm';
import { Role } from '../common/enums/role.enum';
import { JwtPayload } from '../common/interfaces/auth-user.interface';
import { Customer } from '../customers/customer.entity';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

export const BCRYPT_ROUNDS = 10;

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(Customer) private readonly customers: Repository<Customer>,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async register(dto: RegisterDto): Promise<Customer> {
    const existing = await this.customers.findOne({ where: { email: dto.email } });
    if (existing) {
      throw new ConflictException('An account with this email already exists.');
    }
    const customer = this.customers.create({
      fullName: dto.fullName,
      email: dto.email,
      password: await bcrypt.hash(dto.password, BCRYPT_ROUNDS),
      phoneNumber: dto.phoneNumber ?? null,
      role: Role.Customer,
    });
    return this.customers.save(customer);
  }

  async login(dto: LoginDto) {
    const account = await this.customers.findOne({ where: { email: dto.email } });
    const valid = account ? await bcrypt.compare(dto.password, account.password) : false;
    if (!account || !valid) {
      throw new UnauthorizedException('Invalid email or password.');
    }
    const payload: JwtPayload = { sub: account.customerId, email: account.email, role: account.role };
    const expiresIn = parseInt(this.configService.get<string>('JWT_EXPIRES_IN') ?? '3600', 10);
    return {
      accessToken: await this.jwtService.signAsync(payload, { expiresIn }),
      tokenType: 'Bearer',
      expiresIn,
      user: account,
    };
  }

  async profile(customerId: number): Promise<Customer> {
    const account = await this.customers.findOne({ where: { customerId } });
    if (!account) {
      throw new UnauthorizedException('Account no longer exists.');
    }
    return account;
  }
}
