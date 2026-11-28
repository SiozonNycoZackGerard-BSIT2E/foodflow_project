import { IsInt, IsNumber, IsOptional, Max, Min } from 'class-validator';

export class CreateOrderItemDto {
  @IsInt()
  @Min(1)
  foodItemId: number;

  @IsInt()
  @Min(1)
  @Max(100)
  quantity: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  unitPrice?: number;
}
