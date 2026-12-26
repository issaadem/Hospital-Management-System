import { Role } from '@prisma/client';

export const ADMINS: Role[] = [Role.SUPER_ADMIN, Role.BRANCH_ADMIN];
export const FRONT_DESK: Role[] = [...ADMINS, Role.RECEPTIONIST, Role.NURSE];
export const CLINICAL: Role[] = [...ADMINS, Role.DOCTOR, Role.NURSE];
export const BILLING: Role[] = [...ADMINS, Role.RECEPTIONIST, Role.ACCOUNTANT];
export const PATIENT_READ: Role[] = [...ADMINS, Role.RECEPTIONIST, Role.NURSE, Role.DOCTOR, Role.ACCOUNTANT];
export const STAFF: Role[] = Object.values(Role).filter((r) => r !== Role.PATIENT);