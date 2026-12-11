import {
  Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards,
  Req, Res, UseInterceptors, UploadedFile, StreamableFile,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Response } from 'express';
import { createReadStream } from 'fs';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { TasksService } from './tasks.service';
import {
  CreateTaskDto, UpdateTaskDto, ChangeTaskStatusDto, AssignTaskDto,
  AddCommentDto, CreateReminderDto, ListTasksDto, CalendarQueryDto,
} from './tasks.dto';

@UseGuards(AccessTokenGuard)
@Controller('tasks')
export class TasksController {
  constructor(private svc: TasksService) {}

  @Get()
  list(@Query() q: ListTasksDto, @Req() req: any) {
    return this.svc.list(q, req.authUser);
  }

  @Get('kanban')
  kanban(@Req() req: any, @Query('assigneeId') assigneeId?: string) {
    return this.svc.kanban(assigneeId, req.authUser);
  }

  @Get('calendar')
  calendar(@Query() q: CalendarQueryDto, @Req() req: any) {
    return this.svc.calendar(q, req.authUser);
  }

  @Post()
  create(@Body() dto: CreateTaskDto, @Req() req: any) {
    return this.svc.create(dto, req.authUser.id, req.authUser);
  }

  @Get(':id')
  findOne(@Param('id') id: string, @Req() req: any) {
    return this.svc.findOne(id, req.authUser);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateTaskDto, @Req() req: any) {
    return this.svc.update(id, dto, req.authUser.id, req.authUser);
  }

  @Delete(':id')
  remove(@Param('id') id: string, @Req() req: any) {
    return this.svc.remove(id, req.authUser);
  }

  @Post(':id/status')
  changeStatus(@Param('id') id: string, @Body() dto: ChangeTaskStatusDto, @Req() req: any) {
    return this.svc.changeStatus(id, dto, req.authUser);
  }

  @Post(':id/assign')
  addAssignee(@Param('id') id: string, @Body() dto: AssignTaskDto, @Req() req: any) {
    return this.svc.addAssignee(id, dto, req.authUser.id, req.authUser);
  }

  @Delete(':id/assign/:userId')
  removeAssignee(@Param('id') id: string, @Param('userId') userId: string, @Req() req: any) {
    return this.svc.removeAssignee(id, userId, req.authUser.id, req.authUser);
  }

  @Get(':id/comments')
  listComments(@Param('id') id: string, @Req() req: any) {
    return this.svc.listComments(id, req.authUser);
  }

  @Post(':id/comments')
  addComment(@Param('id') id: string, @Body() dto: AddCommentDto, @Req() req: any) {
    return this.svc.addComment(id, dto, req.authUser.id, req.authUser);
  }

  @Get(':id/reminders')
  listReminders(@Param('id') id: string, @Req() req: any) {
    return this.svc.listReminders(id, req.authUser);
  }

  @Post(':id/reminders')
  addReminder(@Param('id') id: string, @Body() dto: CreateReminderDto, @Req() req: any) {
    return this.svc.addReminder(id, dto, req.authUser.id, req.authUser);
  }

  @Delete(':id/reminders/:reminderId')
  removeReminder(@Param('id') id: string, @Param('reminderId') reminderId: string, @Req() req: any) {
    return this.svc.removeReminder(id, reminderId, req.authUser);
  }

  @Get(':id/attachments')
  listAttachments(@Param('id') id: string, @Req() req: any) {
    return this.svc.listAttachments(id, req.authUser);
  }

  @Post(':id/attachments')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024 } }))
  uploadAttachment(
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File,
    @Req() req: any,
  ) {
    return this.svc.saveAttachment(id, file, req.authUser.id, req.authUser);
  }

  @Get('attachments/:attachmentId/download')
  async downloadAttachment(@Param('attachmentId') attachmentId: string, @Req() req: any, @Res() res: Response) {
    const { filePath, fileName, mimeType } = await this.svc.getAttachmentFile(attachmentId, req.authUser);
    res.set({
      'Content-Type': mimeType,
      'Content-Disposition': `attachment; filename="${encodeURIComponent(fileName)}"`,
    });
    createReadStream(filePath).pipe(res);
  }

  @Delete(':id/attachments/:attachmentId')
  removeAttachment(
    @Param('id') id: string,
    @Param('attachmentId') attachmentId: string,
    @Req() req: any,
  ) {
    return this.svc.removeAttachment(id, attachmentId, req.authUser.id, req.authUser);
  }
}
