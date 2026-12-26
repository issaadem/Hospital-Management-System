import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsInt, IsNumber, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, ValidateNested } from 'class-validator';

export class CreateDoctorDto {
  @IsUUID() userId: string;
  @IsString() @MaxLength(80) specialty: string;
  @IsOptional() @IsString() @MaxLength(60) licenseNumber?: string;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) consultationFee: number;
  @IsOptional() @IsInt() @Min(5) @Max(120) slotMinutes?: number;
}

export class UpdateDoctorDto {
  @IsOptional() @IsString() @MaxLength(80) specialty?: string;
  @IsOptional() @IsString() @MaxLength(60) licenseNumber?: string;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) consultationFee?: number;
  @IsOptional() @IsInt() @Min(5) @Max(120) slotMinutes?: number;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class ScheduleSlotDto {
  @IsInt() @Min(0) @Max(6) weekday: number;
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'startTime must be HH:mm' }) startTime: string;
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'endTime must be HH:mm' }) endTime: string;
}

export class SetScheduleDto {
  @IsArray() @ArrayMaxSize(40) @ValidateNested({ each: true }) @Type(() => ScheduleSlotDto) slots: ScheduleSlotDto[];
}