import { Controller, Delete, ForbiddenException, Get, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { TrashListQueryDto } from './trash.dto';
import { TrashService } from './trash.service';

@Controller('trash')
@UseGuards(AccessTokenGuard)
export class TrashController {
  constructor(private readonly trash: TrashService) {}
  @Get() list(@Req() req: Request, @Query() query: TrashListQueryDto) { return this.trash.list(this.actor(req), query); }
  @Post(':id/restore') restore(@Req() req: Request, @Param('id') id: string) { return this.trash.restore(this.actor(req), id); }
  @Delete(':id') permanentlyDelete(@Req() req: Request, @Param('id') id: string) {
    const actor = this.actor(req);
    if (actor.role.key !== 'ADMIN') throw new ForbiddenException('Only an Admin can permanently delete records.');
    return this.trash.permanentlyDelete(actor, id);
  }
  private actor(req: Request) { return req.authUser!; }
}
