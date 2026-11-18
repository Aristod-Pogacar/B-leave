import { Controller, Get, Post, Body, Patch, Param, Delete, Res } from '@nestjs/common';
import type { Response } from 'express';
import { LeaveService } from '../leave/leave.service';
import { CreateLeaveDto } from '../leave/dto/create-leave.dto';
import { UpdateLeaveDto } from '../leave/dto/update-leave.dto';
import { HistoryService } from '../../history/history.service';
import { HistoryReason } from '../../history/entities/history.entity';
import { UserService } from '../../user/user.service';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { LeaveApproveEvent } from 'src/notification/events/leave-approve.event';

@Controller('api/leave')
export class LeaveController {
  constructor(
    private readonly leaveService: LeaveService,
    private readonly historyService: HistoryService,
    private readonly userService: UserService,
    private readonly eventEmitter: EventEmitter2,
  ) { }

  @Post()
  async create(@Body() createLeaveDto: CreateLeaveDto, @Res() res: any) {
    const leave = await this.leaveService.create(createLeaveDto, res);
    if (leave?.status == 200 && leave?.body?.id) {
      await this.historyService.create({
        reason: HistoryReason.LEAVE,
        message: "New leave send by API for employee " + leave.body.employee.matricule,
        created_by: leave.body.employee.matricule,
      });
    }

    return leave;
  }

  @Get('pending/:matriculeManager')
  async pendingLeaves(@Param('matriculeManager') matricule: string) {
    const user = await this.userService.findOneByMatricule(matricule)
    console.log("USER:", user)
    const leaves = await this.leaveService.getNonApprouvedLeaves(user, ['Local_Leave_AMD', 'Indisponibilite_AMD', 'Permission_AMD']);
    console.log("LEAVES:", leaves)
    return leaves;
  }

  @Post('approve-leave/:leaveId/:managerMatricule')
  async approveLeave(@Param('leaveId') leaveId: string, @Param('managerMatricule') managerMatricule: string, @Res() res: Response) {
    const user = await this.userService.findOneByMatricule(managerMatricule)
    if (!user) return res.status(400).send({ message: "une erreur est survenu" })
    await this.leaveService.approveLeave(leaveId, managerMatricule);
    const leave = await this.leaveService.findOne(leaveId);
    if (leave) {
      await this.historyService.create({
        reason: HistoryReason.LEAVE,
        message: "Leave approved by " + user.employee?.firstname + " " + user.employee?.name,
        created_by: managerMatricule,
      });
      this.eventEmitter.emit(
        'leave.approved',
        new LeaveApproveEvent(leave.id, user.id),
      );
    }
    return res.status(200).send({ message: "Leave approved successfully" });
  }

  @Post('reject-leave/:leaveId/:managerMatricule')
  async rejectLeave(@Param('leaveId') leaveId: string, @Param('managerMatricule') managerMatricule: string, @Res() res: Response) {
    const user = await this.userService.findOneByMatricule(managerMatricule)
    if (!user) return res.status(400).send({ message: "une erreur est survenu" })
    await this.leaveService.rejectLeave(leaveId, managerMatricule);
    await this.historyService.create({
      reason: HistoryReason.LEAVE,
      message: "Leave rejected by " + user.employee?.firstname + " " + user.employee?.name,
      created_by: managerMatricule,
    });
    return res.status(200).send({ message: "Leave rejected successfully." });
  }


  @Get('history/:matricule')
  async findAllHistory(@Param('matricule') matricule: string) {
    const leaves = await this.leaveService.findAllHistory(matricule);
    return leaves;
  }

  @Get()
  findAll() {
    return this.leaveService.findAll();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.leaveService.findOne(id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() updateLeaveDto: UpdateLeaveDto) {
    return this.leaveService.update(+id, updateLeaveDto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.leaveService.remove(+id);
  }
}
