import { IsBoolean, IsISO8601, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class CreateAppointmentDto {
  @IsUUID() patientId: string;
  @IsUUID() doctorId: string;
  @IsISO8601() scheduledAt: string;
  @IsOptional() @IsString() @MaxLength(300) reason?: string;
  @IsOptional() @IsBoolean() priority?: boolean;
}