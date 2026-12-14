import { Controller, Get, Post, Body, Patch, Param, Delete, Query, UseGuards, Res, Req, Render } from '@nestjs/common';
import { SmiaOstieService } from './smia_ostie.service';
import { CreateSmiaOstieDto } from './dto/create-smia_ostie.dto';
import { UpdateSmiaOstieDto } from './dto/update-smia_ostie.dto';
import * as express from 'express';
import { RolesGuard } from '../user/role.guard';
import { UserRole } from '../user/entities/user.entity';
import { Roles } from '../user/role.decorator';

@Controller('smia-ostie')
export class SmiaOstieController {
  constructor(private readonly smiaOstieService: SmiaOstieService) { }

  @Get('manager/:id/medical-services')
  async getManagerMedicalServices(@Param('id') managerId: string) {
    return this.smiaOstieService.getManagerConsultations(managerId);
  }

  @Get('export')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.SUPERADMIN, UserRole.HR_LEAD, UserRole.HEAD_HR, UserRole.HR_MANAGER, UserRole.RECEPTIONNIST)
  async export(
    @Res() res: any,
    @Req() req,
    @Query('search') search: string = '',
    @Query('page') page: number = 1,
    @Query('startDate') startDate: string = new Date().toISOString().split('T')[0],
    @Query('endDate') endDate: string = new Date().toISOString().split('T')[0],
  ) {
    const data = await this.smiaOstieService.toExport(search, req.session.user, startDate, endDate);

    await this.smiaOstieService.exportSmiaOstieToExcel(data, res, startDate, endDate);
  }

  @Get('list')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.SUPERADMIN, UserRole.HR_LEAD, UserRole.MANAGER, UserRole.PAYROLL, UserRole.HEAD_HR, UserRole.HR_MANAGER, UserRole.RECEPTIONNIST)
  @Render('medical-service')
  async getMedicalService(
    @Req() req,
    @Query('search') search: string = '',
    @Query('page') page: number = 1,
    @Query('startDate') startDate: string = new Date().toISOString().split('T')[0],
    @Query('endDate') endDate: string = new Date().toISOString().split('T')[0],
  ) {
    const limit = 20;
    const { data, total, totalPages } = await this.smiaOstieService.paginateMedicalService(
      search,
      Number(page),
      limit,
      req.session.user,
      startDate,
      endDate,
    );

    const currentPage = Number(page);
    const maxButtons = 7;
    let startPage = Math.max(1, currentPage - Math.floor(maxButtons / 2));
    let endPage = startPage + maxButtons - 1;

    if (endPage > totalPages) {
      endPage = totalPages;
      startPage = Math.max(1, endPage - maxButtons + 1);
    }

    return {
      title: 'Medical Service',
      data,
      search,
      startDate,
      endDate,
      total,
      totalPages,
      startPage,
      endPage,
      currentPage,
      user: req.session.user,
    };
  }

  @Get('add')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.SUPERADMIN, UserRole.RECEPTIONNIST)
  @Render('add-medical-service')
  async getAddMedicalService(
    @Req() req,
  ) {
    return {
      title: 'Add Medical Service',
      user: req.session.user,
    };
  }

  @Post('call/:id')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.SUPERADMIN, UserRole.RECEPTIONNIST)
  async call(@Res() res: any, @Param('id') id: string, @Query('url') url: string = '/smia-ostie/list') {
    console.log("CALLED:", id);

    await this.smiaOstieService.call(id);
    const message = "Employee called.";
    res.redirect(`${url}?message=${message}`);
  }

  @Post('gone/:id')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.SUPERADMIN, UserRole.RECEPTIONNIST)
  async gone(@Res() res: any, @Param('id') id: string, @Query('url') url: string = '/smia-ostie/list') {
    await this.smiaOstieService.gone(id);
    const message = "Employee gone.";
    res.redirect(`${url}?message=${message}`);
  }

  @Post('add')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.SUPERADMIN, UserRole.RECEPTIONNIST)
  async add(@Res() res: any, @Body() createSmiaOstieDto: CreateSmiaOstieDto) {
    await this.smiaOstieService.create(createSmiaOstieDto);
    const message = "Employee consulation added successfully.";
    res.redirect('/smia-ostie/list?message=' + message);
  }

  @Post()
  create(@Body() createSmiaOstieDto: CreateSmiaOstieDto, @Res() res: express.Response) {
    console.log("CONSULTATION:", createSmiaOstieDto);

    this.smiaOstieService.create(createSmiaOstieDto).then((consultation) => {
      if (consultation.status && consultation.status === "error") return res.status(404).send(consultation)
      return res.status(200).send(consultation);
    }).catch((error) => res.status(404).send(error));
  }

  @Get()
  findAll() {
    return this.smiaOstieService.findAll();
  }

  @Get('list/today')
  findByDateDoingToday() {
    return this.smiaOstieService.findByDateDoingToday();
  }

  @Post('list/by-date')
  findByDate(@Body() { date }: { date: string }) {
    return this.smiaOstieService.findByDate(new Date(date));
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.smiaOstieService.findOne(id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() updateSmiaOstieDto: UpdateSmiaOstieDto) {
    return this.smiaOstieService.update(id, updateSmiaOstieDto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.smiaOstieService.remove(id);
  }

  @Get('stats/week')
  getWeeklyStats(@Query('site') site: string) {
    return this.smiaOstieService.countByDayForCurrentWeek(site);
  }

}
