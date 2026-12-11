import { RolesController } from './admin/roles.controller';
import { RolesService } from './admin/roles.service';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { ScheduleModule } from '@nestjs/schedule';
import { resolve } from 'node:path';
import { AuthModule } from './auth/auth.module';
import { HealthController } from './health.controller';
import { PrismaModule } from './prisma.module';
import { TodayController } from './today.controller';
import { TodayService } from './today.service';
import { UsersController } from './admin/users.controller';
import { UsersService } from './admin/users.service';
import { MastersController } from './admin/masters.controller';
import { MastersService } from './admin/masters.service';
import { LeadsModule } from './leads/leads.module';
import { TasksModule } from './tasks/tasks.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { FieldActivityModule } from './field-activity/field-activity.module';
import { SystemActivityController } from './admin/system-activity.controller';
import { SystemActivityService } from './admin/system-activity.service';
import { TrashController } from './admin/trash.controller';
import { TrashService } from './admin/trash.service';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: resolve(__dirname, '../../.env') }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 100 }]),
    ScheduleModule.forRoot(),
    PrismaModule,
    AuthModule,
    LeadsModule,
    TasksModule,
    DashboardModule,
    FieldActivityModule,
  ],
  controllers: [RolesController, HealthController, TodayController, UsersController, MastersController, SystemActivityController, TrashController],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }, RolesService, UsersService, MastersService, TodayService, SystemActivityService, TrashService],
})
export class AppModule {}
