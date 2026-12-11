import { isCustom } from './auth/access-policy';
import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { AccessTokenGuard } from './auth/access-token.guard';
import { TodayService } from './today.service';

@Controller('today')
@UseGuards(AccessTokenGuard)
export class TodayController {
  constructor(private readonly today: TodayService) {}

  @Get()
  getToday(@Req() request: Request) {
    return isCustom(request.authUser!) ? this.today.getForUser(request.authUser!.id, new Date(), request.authUser!) : this.today.getForUser(request.authUser!.id);
  }
}
