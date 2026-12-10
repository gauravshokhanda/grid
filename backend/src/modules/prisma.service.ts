import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  async onModuleInit() {
    try {
      await this.$connect();
      const [database] = await this.$queryRaw<Array<{ databaseName: string }>>`SELECT DATABASE() AS databaseName`;
      if (database?.databaseName !== 'grid_v2') {
        throw new Error('DATABASE_URL must point to the Grid V2 database named grid_v2.');
      }
      this.logger.log(`MySQL connected to database "${database.databaseName}".`);
    } catch (error) {
      await this.$disconnect().catch(() => undefined);
      const code = typeof error === 'object' && error !== null && 'code' in error
        ? ` (${String((error as { code: unknown }).code)})`
        : '';
      const reason = error instanceof Error && error.message.includes('must point to')
        ? 'DATABASE_URL is not targeting grid_v2'
        : 'check the private DATABASE_URL, MySQL service, and database permissions';
      const message = `MySQL connection failed${code}: ${reason}.`;
      this.logger.error(message);
      throw new Error(message);
    }
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
