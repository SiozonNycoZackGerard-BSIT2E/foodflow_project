import { IsEnum } from 'class-validator';
import { OrderStatus } from '../../common/enums/order-status.enum';

export class UpdateOrderDto {
  @IsEnum(OrderStatus, {
    message: `orderStatus must be one of: ${Object.values(OrderStatus).join(', ')}`,
  })
  orderStatus: OrderStatus;
}
