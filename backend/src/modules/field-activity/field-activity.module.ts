import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { FieldActivityController } from './field-activity.controller';
import { FieldActivityService } from './field-activity.service';
import { OfficeSettingsController } from './office-settings.controller';
import { OfficeSettingsService } from './office-settings.service';
import { FieldActivityReportsService } from './field-activity-reports.service';

@Module({ imports: [AuthModule], controllers: [FieldActivityController, OfficeSettingsController], providers: [FieldActivityService, OfficeSettingsService, FieldActivityReportsService] })
export class FieldActivityModule {}
