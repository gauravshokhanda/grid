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
import { UsersController } from './admin/users.controller';
import { UsersService } from './admin/users.service';
import { MastersController } from './admin/masters.controller';
import { MastersService } from './admin/masters.service';
import { LeadsModule } from './leads/leads.module';
import { TasksModule } from './tasks/tasks.module';
import { DashboardModule } from './dashboard/dashboard.module';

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
  ],
  controllers: [HealthController, TodayController, UsersController, MastersController],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }, UsersService, MastersService],
})
export class AppModule {}
