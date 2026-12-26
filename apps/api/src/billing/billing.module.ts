import { Module } from '@nestjs/common';
import { InvoicesController, ServicesController } from './billing.controller';
import { InvoicesService } from './invoices.service';
import { ServicesService } from './services.service';

@Module({ controllers: [ServicesController, InvoicesController], providers: [InvoicesService, ServicesService] })
export class BillingModule {}