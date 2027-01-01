import { Gender } from '@prisma/client';
import { OmitType, PartialType } from '@nestjs/mapped-types';
import { IsEmail, IsEnum, IsIn, IsOptional, IsString, IsUUID, Matches, MaxLength, MinLength, ValidateIf } from 'class-validator';

export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

export const MARITAL_STATUSES = ['SINGLE', 'MARRIED', 'DIVORCED', 'WIDOWED'];
export const LANGUAGES = ['AMHARIC', 'ENGLISH', 'AFAAN_OROMO', 'TIGRINYA', 'SOMALI', 'OTHER'];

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
  @ValidateIf((o: CreatePatientDto) => !!o.email) @IsEmail() @MaxLength(120) email?: string;
  @IsOptional() @IsIn(MARITAL_STATUSES) maritalStatus?: string | null;
  @IsOptional() @IsIn(LANGUAGES) preferredLanguage?: string | null;
  @IsOptional() @IsString() @MaxLength(120) occupation?: string;
  @IsOptional() @IsString() @MaxLength(80) city?: string;
  @IsOptional() @IsString() @MaxLength(80) subCity?: string;
  @IsOptional() @IsString() @MaxLength(40) woreda?: string;
  @IsOptional() @IsString() @MaxLength(40) houseNumber?: string;
  @IsOptional() @IsString() @MaxLength(60) emergencyContactRelation?: string;
  @IsOptional() @IsString() @MaxLength(1000) chronicConditions?: string;
  @IsOptional() @IsString() @MaxLength(1000) currentMedications?: string;
  @IsOptional() @IsString() @MaxLength(1000) pastSurgeries?: string;
  @IsOptional() @IsString() @MaxLength(1000) familyHistory?: string;
  @IsOptional() @IsUUID() branchId?: string;
}

export class UpdatePatientDto extends PartialType(OmitType(CreatePatientDto, ['branchId'] as const)) {}