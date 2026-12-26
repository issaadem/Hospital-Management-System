import { PaymentMethod } from '@prisma/client';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsEnum, IsIn, IsInt, IsNumber, IsOptional, IsPositive, IsString, IsUUID, Matches, Max, MaxLength, Min, ValidateNested } from 'class-validator';

export const SERVICE_CATEGORIES = ['CONSULTATION', 'LAB', 'PHARMACY', 'PROCEDURE', 'OTHER'];

export class InvoiceLineDto {
  @IsOptional() @IsUUID() serviceItemId?: string;
  @IsOptional() @IsString() @MaxLength(200) description?: string;
  @IsInt() @Min(1) @Max(1000) quantity: number;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) unitPrice?: number;
}

export class CreateInvoiceDto {
  @IsUUID() patientId: string;
  @IsOptional() @IsUUID() visitId?: string;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(50) @ValidateNested({ each: true }) @Type(() => InvoiceLineDto) lines: InvoiceLineDto[];
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) discount?: number;
  @IsOptional() @IsString() @MaxLength(300) notes?: string;
}

export class PayDto {
  @IsNumber({ maxDecimalPlaces: 2 }) @IsPositive() amount: number;
  @IsEnum(PaymentMethod) method: PaymentMethod;
  @IsOptional() @IsString() @MaxLength(100) reference?: string;
}

export class CreateServiceDto {
  @Matches(/^[A-Z0-9-]{2,30}$/, { message: 'code must be A-Z, 0-9 or -' }) code: string;
  @IsString() @MaxLength(120) name: string;
  @IsOptional() @IsString() @MaxLength(120) nameAm?: string;
  @IsIn(SERVICE_CATEGORIES) category: string;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) price: number;
}