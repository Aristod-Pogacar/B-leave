import { Controller, Get, Post, Body, Patch, Param, Delete, UseGuards, Res, Query, Render, Req } from '@nestjs/common';
import { Permission2hService } from './permission2h.service';
import { CreatePermission2hDto } from './dto/create-permission2h.dto';
import { UpdatePermission2hDto } from './dto/update-permission2h.dto';
import type { Response } from 'express';
import { Roles } from '../user/role.decorator';
import { Site, UserRole } from '../user/entities/user.entity';
import { RolesGuard } from '../user/role.guard';
import { HistoryReason } from '../history/entities/history.entity';
import { HistoryService } from '../history/history.service';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Permission2hCreatedEvent } from '../notification/events/permission-created.event';
import { UserService } from '../user/user.service';
import { LeaveStatus } from 'src/leave/entities/leave.entity';
import * as express from 'express';

@Controller('permission2h')
export class Permission2hController {
  constructor(
    private readonly permission2hService: Permission2hService,
    private readonly historyService: HistoryService,
    private readonly userService: UserService,
    private readonly eventEmitter: EventEmitter2,
  ) { }

  @Get('approuve-permission-2h')
  @UseGuards(RolesGuard)
  @Roles(UserRole.SUPERADMIN, UserRole.MANAGER, UserRole.PRODUCTION_MANAGER, UserRole.HR_LEAD, UserRole.ADMIN, UserRole.HEAD_HR, UserRole.HR_MANAGER, UserRole.PAYROLL, UserRole.RECEPTIONNIST)
  @Render('approuve-permission-2h')
  async approuveLeaves(@Req() req: any, @Query() error?: string) {
    const permissions = await this.permission2hService.getNonApprouvedLeaves(req.session.user.id);
    return { title: "Approuve Permission 2h", error: error ? error : null, permissions: permissions };
  }

  @Post('approve-permission-2h/:permissionId')
  @UseGuards(RolesGuard)
  @Roles(UserRole.SUPERADMIN, UserRole.MANAGER, UserRole.PRODUCTION_MANAGER, UserRole.HR_LEAD, UserRole.ADMIN, UserRole.PAYROLL, UserRole.RECEPTIONNIST)
  async approveLeave(@Param('permissionId') permissionId: string, @Res() res: Response, @Req() req: any) {
    const permission = await this.permission2hService.findOne(permissionId);
    if (!permission) {
      return res.redirect('/permission2h/approuve-permission-2h');
    }
    await this.permission2hService.approveLeave(permissionId, req.session.user.id);
    await this.historyService.create({
      reason: HistoryReason.PERMISSION_2H,
      message: "Permission 2h " + permission.date + " of " + permission.employee.name + " " + permission.employee.firstname + " approved by " + req.session.user.firstName + " " + req.session.user.name,
      created_by: req.session.user.matricule,
    });
    res.redirect('/permission2h/approuve-permission-2h');
  }

  @Post('reject-permission-2h/:permissionId')
  @UseGuards(RolesGuard)
  @Roles(UserRole.SUPERADMIN, UserRole.MANAGER, UserRole.PRODUCTION_MANAGER, UserRole.HR_LEAD, UserRole.ADMIN, UserRole.PAYROLL, UserRole.RECEPTIONNIST)
  async rejectLeave(@Param('permissionId') permissionId: string, @Res() res: Response, @Req() req: any) {
    const permission = await this.permission2hService.findOne(permissionId);
    if (!permission) {
      return res.redirect('/permission2h/approuve-permission-2h');
    }
    await this.permission2hService.rejectLeave(permissionId, req.session.user.id);
    await this.historyService.create({
      reason: HistoryReason.PERMISSION_2H,
      message: "Permission 2h " + permission.date + " of " + permission.employee.name + " " + permission.employee.firstname + " rejected by " + req.session.user.firstName + " " + req.session.user.name,
      created_by: req.session.user.matricule,
    });
    res.redirect('/permission2h/approuve-permission-2h');
  }

  @Get('export')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.SUPERADMIN, UserRole.PAYROLL, UserRole.MANAGER, UserRole.HR_LEAD, UserRole.PRODUCTION_MANAGER, UserRole.HEAD_HR, UserRole.HR_MANAGER, UserRole.RECEPTIONNIST)
  async export(
    @Res() res: Response,
    @Req() req,
    @Query('search') search = '',
    @Query('startDate') startDate = new Date().toISOString().split('T')[0],
    @Query('endDate') endDate = new Date().toISOString().split('T')[0],
    @Query('site') site = '',
  ) {
    const data = await this.permission2hService.getToExport(
      search,
      startDate,
      endDate,
      site,
      req.session.user,
    );

    // create a simple date range string (ex: "01/01/2024-10/01/2024")
    const formatDate = (dateString: string) =>
      new Date(dateString).toLocaleDateString('en-GB');

    const dateRange = `${formatDate(startDate)}-${formatDate(endDate)}`;
    const { data: toExport, total: toExportTotal } = await this.permission2hService.getToExport(
      search,
      startDate,
      endDate,
      site,
      req.session.user,
    );

    await this.permission2hService.exportPermission2hToExcel(toExport, res, dateRange);
  }

  @Get('list')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.SUPERADMIN, UserRole.PAYROLL, UserRole.MANAGER, UserRole.HR_LEAD, UserRole.PRODUCTION_MANAGER, UserRole.HEAD_HR, UserRole.HR_MANAGER, UserRole.RECEPTIONNIST)
  @Render('permission-2h')
  async permission2h(
    @Req() req,
    @Query('page') page = 1,
    @Query('search') search = '',
    @Query('startDate') startDate = new Date().toISOString().split('T')[0],
    @Query('endDate') endDate = new Date().toISOString().split('T')[0],
    @Query('site') site = '',
  ) {
    const limit = 20;
    const { data, total, totalPages } =
      await this.permission2hService.paginatePermission2h(
        search,
        Number(page),
        limit,
        startDate,
        endDate,
        site,
        req.session.user,
      );

    const currentPage = Number(page);
    const maxButtons = 7;

    let startPage = Math.max(1, currentPage - Math.floor(maxButtons / 2));
    let endPage = startPage + maxButtons - 1;

    if (endPage > totalPages) {
      endPage = totalPages;
      startPage = Math.max(1, endPage - maxButtons + 1);
    }
    const allowedSites = this.getAllowedSites(req.session.user.site);
    const KEYS = allowedSites.map(val => {
      // On cherche la clé dans l'objet Site qui possède cette valeur
      const key = (Object.keys(Site) as (keyof typeof Site)[]).find(
        k => Site[k] === val
      );
      return key;
    });

    return {
      totalPermissions: total,
      currentPage,
      totalPages,
      startPage,
      endPage,
      data,
      total,
      search,
      startDate,
      endDate,
      allowedSites,
      KEYS,
      site,
      title: 'Permission 2h',
      user: req.session.user,
    };
  }

  @Post()
  async create(@Body() createPermission2hDto: CreatePermission2hDto, @Res() res: express.Response) {
    this.permission2hService.create(createPermission2hDto).then((permission2h) => {
      this.eventEmitter.emit(
        'permission2h.created',
        new Permission2hCreatedEvent(permission2h.id),
      );
      return res.status(200).send(permission2h);
    }).catch((error) => {
      if (error.message == `Employee with matricule ${createPermission2hDto.employee} not found`)
        return res.status(404).send({
          "status": "error",
          "message": `Employee with matricule ${createPermission2hDto.employee} not found`
        })
    });
  }

  @Get('requests/:managerMatricule')
  async findRequests(
    @Param('managerMatricule') managerMatricule: string,
  ) {
    const user = await this.userService.findOneByMatricule(managerMatricule)
    const permission2h = await this.permission2hService.getNonApprouvedLeaves(user?.id, [LeaveStatus.APPROVED_BY_MANAGER])
    return permission2h;
  }

  @Post('approuve/:id/:managerMatricule')
  async approuve(
    @Param('id') id: string,
    @Param('managerMatricule') managerMatricule: string,
    @Res() res: Response
  ) {
    const permission = await this.permission2hService.findOne(id);
    if (!permission) {
      return res.status(400).send({ message: "2h Permission not found" });
    }
    const user = await this.userService.findOneByMatricule(managerMatricule)
    if (!user) {
      return res.status(400).send({ message: "Approver not found" });
    }
    await this.permission2hService.approveLeave(id, user.id);
    await this.historyService.create({
      reason: HistoryReason.PERMISSION_2H,
      message: "Permission 2h " + permission.date + " of " + permission.employee.name + " " + permission.employee.firstname + " approved by " + user.employee?.firstname + " " + user.employee?.name,
      created_by: managerMatricule,
    });
    return res.status(200).send({ message: "2h Permission approved successfully" });
  }

  @Post('reject/:id/:managerMatricule')
  async reject(
    @Param('id') id: string,
    @Param('managerMatricule') managerMatricule: string,
    @Res() res: Response
  ) {
    const permission = await this.permission2hService.findOne(id);
    if (!permission) {
      return res.status(400).send({ message: "2h Permission not found" });
    }
    const user = await this.userService.findOneByMatricule(managerMatricule)
    if (!user) {
      return res.status(400).send({ message: "Approver not found" });
    }
    await this.permission2hService.rejectLeave(id, user.id);
    await this.historyService.create({
      reason: HistoryReason.PERMISSION_2H,
      message: "Permission 2h " + permission.date + " of " + permission.employee.name + " " + permission.employee.firstname + " rejected by " + user.employee?.firstname + " " + user.employee?.name,
      created_by: managerMatricule,
    });
    return res.status(200).send({ message: "2h Permission rejected successfully" });
  }

  @Get()
  findAll() {
    return this.permission2hService.findAll();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.permission2hService.findOne(id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() updatePermission2hDto: UpdatePermission2hDto) {
    return this.permission2hService.update(id, updatePermission2hDto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.permission2hService.remove(id);
  }

  private getAllowedSites(userSite: string): string[] {

    if (userSite === Site.MADA) {
      return [Site.ABE1, Site.ABE2, Site.TANA]; // pas de filtre
    }

    if (userSite === Site.REGIONAL) {
      return [Site.ABE1, Site.ABE2, Site.TANA, Site.MRU];
    }

    if (userSite === Site.ANTSIRABE) {
      return [Site.ABE1, Site.ABE2];
    }

    return [userSite];
  }
}
