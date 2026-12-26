import { Gender } from '@prisma/client';
import { OmitType, PartialType } from '@nestjs/mapped-types';
import { IsEnum, IsIn, IsOptional, IsString, IsUUID, Matches, MaxLength, MinLength } from 'class-validator';

export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

export class CreatePatientDto {
  @IsString() @MinLength(2) @MaxLength(120) fullName: string;
  @IsOptional() @IsString() @MaxLength(120) fullNameAm?: string;
  @IsEnum(Gender) gender: Gender;
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'dateOfBirth must be YYYY-MM-DD' }) dateOfBirth: string;
  @IsOptional() @IsString() @MaxLength(30) phone?: string;
  @IsOptional() @IsString() @MaxLength(40) nationalId?: string;
  @IsOptional() @IsString() @MaxLength(200) address?: string;
  @IsOptional() @IsString() @MaxLength(120) emergencyContactName?: string;
  @IsOptional() @IsString() @MaxLength(30) emergencyContactPhone?: string;
  @IsOptional() @IsIn(BLOOD_GROUPS) bloodGroup?: string;
  @IsOptional() @IsString() @MaxLength(500) allergies?: string;
  @IsOptional() @IsString() @MaxLength(120) insuranceProvider?: string;
  @IsOptional() @IsString() @MaxLength(60) insuranceNumber?: string;
  @IsOptional() @IsUUID() branchId?: string;
}

export class UpdatePatientDto extends PartialType(OmitType(CreatePatientDto, ['branchId'] as const)) {}