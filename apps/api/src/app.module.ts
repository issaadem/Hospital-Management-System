import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { PrismaModule } from './prisma/prisma.module';
import { AuditModule } from './audit/audit.module';
import { AuthModule } from './auth/auth.module';
import { BranchesModule } from './branches/branches.module';
import { UsersModule } from './users/users.module';
import { PatientsModule } from './patients/patients.module';
import { DoctorsModule } from './doctors/doctors.module';
import { AppointmentsModule } from './appointments/appointments.module';
import { VisitsModule } from './visits/visits.module';
import { BillingModule } from './billing/billing.module';
import { StatsModule } from './stats/stats.controller';
import { LabModule } from './lab/lab.module';
import { FrontDeskModule } from './front-desk/front-desk.module';
import { RecordsModule } from './records/records.module';
import { PharmacyModule } from './pharmacy/pharmacy.module';
import { InpatientModule } from './inpatient/inpatient.module';
import { FinanceModule } from './finance/finance.module';
import { HrModule } from './hr/hr.module';
import { EmergencyModule } from './emergency/emergency.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { RadiologyModule } from './radiology/radiology.module';
import { BloodBankModule } from './blood-bank/blood-bank.module';
import { OtModule } from './ot/ot.module';
import { MaternityModule } from './maternity/maternity.module';
import { PortalModule } from './portal/portal.module';
import { EquipmentModule } from './equipment/equipment.module';
import { QualityModule } from './quality/quality.module';
import { HealthController } from './health/health.controller';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 300 }]),
    PrismaModule, AuditModule, AuthModule, BranchesModule, UsersModule, PatientsModule,
    DoctorsModule, AppointmentsModule, VisitsModule, BillingModule, StatsModule, LabModule, FrontDeskModule, RecordsModule, PharmacyModule, InpatientModule, FinanceModule, HrModule, EmergencyModule, AnalyticsModule, RadiologyModule, BloodBankModule, OtModule, MaternityModule, PortalModule, EquipmentModule, QualityModule,
  ],
  controllers: [HealthController],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}