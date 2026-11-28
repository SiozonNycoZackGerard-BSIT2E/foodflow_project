import { Role } from '../enums/role.enum';

export interface AuthUser {
  customerId: number;
  email: string;
  role: Role;
}

export interface JwtPayload {
  sub: number;
  email: string;
  role: Role;
}
