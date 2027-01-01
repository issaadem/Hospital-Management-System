import { IsIn, IsInt, IsNumber, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min } from 'class-validator';

export class StartVisitDto {
  @IsUUID() appointmentId: string;
}

export class UpdateVisitDto {
  @IsOptional() @IsString() @MaxLength(500) chiefComplaint?: string;
  @IsOptional() @IsNumber() @Min(30) @Max(45) temperatureC?: number;
  @IsOptional() @IsInt() @Min(20) @Max(250) pulse?: number;
  @IsOptional() @IsInt() @Min(40) @Max(300) systolic?: number;
  @IsOptional() @IsInt() @Min(20) @Max(200) diastolic?: number;
  @IsOptional() @IsInt() @Min(4) @Max(80) respiratoryRate?: number;
  @IsOptional() @IsInt() @Min(40) @Max(100) spo2?: number;
  @IsOptional() @IsNumber() @Min(0.3) @Max(500) weightKg?: number;
  @IsOptional() @IsNumber() @Min(20) @Max(260) heightCm?: number;
  @IsOptional() @IsIn(['NEW', 'FOLLOW_UP', 'EMERGENCY']) visitType?: string;
  @IsOptional() @IsString() @MaxLength(120) symptomDuration?: string;
  @IsOptional() @IsInt() @Min(0) @Max(10) painScore?: number;
  @IsOptional() @IsNumber() @Min(20) @Max(1000) bloodSugar?: number;
  @IsOptional() @IsString() @MaxLength(2000) reviewOfSystems?: string;
  @IsOptional() @IsString() @MaxLength(1000) secondaryDiagnosis?: string;
  @IsOptional() @IsString() @MaxLength(1000) proceduresDone?: string;
  @IsOptional() @IsString() @MaxLength(2000) patientAdvice?: string;
  @IsOptional() @IsString() @MaxLength(200) referredTo?: string;
  @IsOptional() @IsString() @MaxLength(1000) referralReason?: string;
  @IsOptional() @IsString() @MaxLength(2000) history?: string;
  @IsOptional() @IsString() @MaxLength(2000) examination?: string;
  @IsOptional() @IsString() @MaxLength(1000) diagnosis?: string;
  @IsOptional() @IsString() @MaxLength(20) icdCode?: string;
  @IsOptional() @IsString() @MaxLength(2000) plan?: string;
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'followUpDate must be YYYY-MM-DD' }) followUpDate?: string;
}

export class PrescriptionDto {
  @IsString() @MaxLength(120) drugName: string;
  @IsString() @MaxLength(60) dosage: string;
  @IsString() @MaxLength(60) frequency: string;
  @IsString() @MaxLength(60) duration: string;
  @IsOptional() @IsString() @MaxLength(200) instructions?: string;
}