import { Controller, Get, Post, Body, Patch, Param, Delete, UploadedFile, Render, UseInterceptors, Res, Query, UseGuards, Req, BadRequestException } from '@nestjs/common';
import express from 'express'; // ✅ SEULE VERSION CORRECTE
import { FileInterceptor } from '@nestjs/platform-express';
import { EmployeeService } from './employee.service';
import { CreateEmployeeDto } from './dto/create-employee.dto';
import { UpdateEmployeeDto } from './dto/update-employee.dto';
import { memoryStorage } from 'multer';
import { RolesGuard } from '../user/role.guard';
import { Roles } from '../user/role.decorator';
import { Site, User, UserRole } from '../user/entities/user.entity';
import * as XLSX from 'xlsx';
import { UserService } from '../user/user.service';
import { HistoryService } from '../history/history.service';
import { HistoryReason } from '../history/entities/history.entity';
import * as bcrypt from 'bcrypt';
import { EmployeeType } from './entities/employee.entity';
import type { Response } from 'express';
import { CertificateRequestDto } from './dto/certificate-request.dto';

@Controller('employee')
export class EmployeeController {
  constructor(
    private readonly employeeService: EmployeeService,
    private readonly userService: UserService,
    private readonly historyService: HistoryService,
  ) { }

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

  @Get('confirm-archive/:id')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.SUPERADMIN, UserRole.HR_LEAD)
  @Render('confirm-archive')
  async getEmployeeConfirmArchive(@Param('id') id: string, @Req() req: any) {
    const employee = await this.employeeService.findOne(id);
    return { title: "Confirm archive", employee };
  }

  @Post('confirm-archive/:id')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.SUPERADMIN, UserRole.HR_LEAD)
  async getEmployeeConfirmArchivePost(@Param('id') id: string, @Req() req: any, @Res() res: express.Response, @Body() body: any) {
    const employee = await this.employeeService.archiveEmployee(id, body.DOR);
    await this.historyService.create({
      reason: HistoryReason.EMPLOYEE,
      message: `Employee ${employee.matricule} archived by ${req.session.user.firstName} ${req.session.user.name}`,
      created_by: req.session.user.matricule,
    });
    return res.redirect(`/employee/list`);
  }

  @Get('details/:id')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.SUPERADMIN, UserRole.MANAGER, UserRole.PAYROLL, UserRole.HR_LEAD, UserRole.PRODUCTION_MANAGER, UserRole.HEAD_HR, UserRole.HR_MANAGER)
  @Render('employee')
  async getEmployee(@Param('id') id: string, @Req() req: any) {
    const employee = await this.employeeService.findOne(id);
    return { title: "Employee details", employee };
  }

  @Get('edit/:id')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.SUPERADMIN)
  @Render('edit-employee')
  async getEmployeeEdit(@Param('id') id: string, @Req() req: any, @Query('error') error: string = '') {
    const allowedSites = this.getAllowedSites(req.session.user.site);
    const employee = await this.employeeService.findOne(id);
    const KEYS = allowedSites.map(val => {
      // On cherche la clé dans l'objet Site qui possède cette valeur
      const key = (Object.keys(Site) as (keyof typeof Site)[]).find(
        k => Site[k] === val
      );
      return key;
    });
    return { title: "Edit employee", employee, allowedSites, KEYS, error };
  }

  @Post('edit/:id')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.SUPERADMIN)
  async postEmployeeEdit(@Param('id') id: string, @Body() body: any, @Res() res: any) {
    const managerId = body.managerId;
    // delete body.managerId;
    return await this.employeeService.updateEmployee(id, body, res, managerId);
  }

  @Get('list')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.SUPERADMIN, UserRole.HR_LEAD, UserRole.MANAGER, UserRole.PAYROLL, UserRole.PRODUCTION_MANAGER, UserRole.HEAD_HR, UserRole.HR_MANAGER)
  @Render('employee-list')
  async getMedicalService(
    @Req() req,
    @Query('search') search: string = '',
    @Query('page') page: number = 1,
    @Query('startDate') startDate: string = '',
    @Query('endDate') endDate: string = '',
  ) {
    const limit = 20;
    const { data, total, totalPages } = await this.employeeService.paginateEmployee(
      search,
      Number(page),
      limit,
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

    return {
      title: 'Employee list',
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

  @Post('compare')
  compare(@Body() data: any) {
    return this.employeeService.compare(data);
  }

  @Get('import-password')
  @Render('import-password')
  @UseGuards(RolesGuard)
  @Roles(UserRole.SUPERADMIN, UserRole.ADMIN)
  async getImportPassword(@Req() req: any) {
    return { title: "Import Password", error: req.query.error };
  }

  @Post('import-password')
  @UseGuards(RolesGuard)
  @Roles(UserRole.SUPERADMIN, UserRole.ADMIN)
  @UseInterceptors(FileInterceptor('file'))
  async importFromPassword(
    @Body() body: any,
    @UploadedFile() file: Express.Multer.File,
    @Res() res: any,
    @Req() req: any,
  ) {

    if (file) {
      const workbook = XLSX.read(file.buffer, { type: 'buffer' });
      const worksheet = workbook.Sheets[workbook.SheetNames[0]];

      const rows: any[] = XLSX.utils.sheet_to_json(worksheet);

      // 🎯 Sélectionner uniquement certains champs
      const filtered = rows.map(row => ({
        // matricule: row['matricule'],
        // app_password: row['app_password'],
        // onehr_password: row['onehr_password']
        matricule: "" + row['Emp Id'],
        app_password: "" + row['App password'],
        onehr_password: "" + row['Onehr password']
      }));

      // ❗ ignorer lignes vides
      const cleanData = filtered.filter(x => x.matricule);

      for (const data of cleanData) {

        await this.employeeService.updatePassword(data);
      }
      await this.historyService.create({
        reason: HistoryReason.EMPLOYEE,
        message: "Import password send by " + req.session.user.firstName + " " + req.session.user.name,
        created_by: req.session.user.matricule,
      });
      return res.redirect('/');
    } else {
      throw new BadRequestException('Aucun fichier reçu');
    }
  }

  @Get('import-manager')
  @Render('import-manager')
  @UseGuards(RolesGuard)
  @Roles(UserRole.SUPERADMIN, UserRole.ADMIN)
  async getImportManager(@Req() req: any) {
    return { title: "Import Manager", error: req.query.error };
  }

  @Post('import-manager')
  @UseGuards(RolesGuard)
  @Roles(UserRole.SUPERADMIN, UserRole.ADMIN)
  @UseInterceptors(FileInterceptor('file'))
  async importFromManager(
    @Body() body: any,
    @UploadedFile() file: Express.Multer.File,
    @Res() res: any,
    @Req() req: any,
  ) {

    if (file) {
      const workbook = XLSX.read(file.buffer, { type: 'buffer' });
      const worksheet = workbook.Sheets[workbook.SheetNames[0]];

      const rows: any[] = XLSX.utils.sheet_to_json(worksheet);

      // 🎯 Sélectionner uniquement certains champs
      const filtered = rows.map(row => ({
        matricule: row['matricule'],
        manager: row['manager']
      }));

      // ❗ ignorer lignes vides
      const cleanData = filtered.filter(x => x.matricule);

      for (const data of cleanData) {

        await this.employeeService.updateManager(data);
      }
      await this.historyService.create({
        reason: HistoryReason.EMPLOYEE,
        message: "Import manager by " + req.session.user.firstName + " " + req.session.user.name,
        created_by: req.session.user.matricule,
      });

      // 🎯 Sélectionner uniquement certains champs
      const filtered2 = rows.map(row => ({
        matricule: "" + row['Emp Id'],
        app_password: "" + row['App password'],
        onehr_password: "" + row['Onehr password']
        // matricule: row['matricule'],
        // app_password: row['app_password'],
        // onehr_password: row['onehr_password']
      }));

      // ❗ ignorer lignes vides
      const cleanData2 = filtered2.filter(x => x.matricule);

      for (const data of cleanData2) {

        await this.employeeService.updatePassword(data);
      }
      await this.historyService.create({
        reason: HistoryReason.EMPLOYEE,
        message: "Import password send by " + req.session.user.firstName + " " + req.session.user.name,
        created_by: req.session.user.matricule,
      });
      return res.redirect('/');
    } else {
      const error = "Aucun fichier reçu";
      return res.redirect('/employee/import-manager?error=' + error);
    }
  }

  @Get('finding/search-list')
  async search(@Query('q') q: string, @Req() req: any) {
    return this.employeeService.search(q, req.session.user);
  }

  @Get('finding/search-for-user')
  async searchForUser(@Query('q') q: string, @Req() req: any) {
    return this.employeeService.searchForUser(q, req.session.user);
  }

  @Get('find-one-by-matricule')
  async findOneByMatricule(@Query('matricule') matricule: string) {
    return await this.employeeService.findOneByMatricule(matricule);
  }

  @Get('find-one-by-name')
  async findOneByName(@Query('name') name: string) {
    return this.employeeService.findOneByName(name);
  }

  @Get('find-by-line')
  async findByLine(@Query('line') line: string) {
    return this.employeeService.findByLine(line);
  }

  @Get('find-by-section')
  async findBySection(@Query('section') section: string) {
    return this.employeeService.findBySection(section);
  }

  @Get('find-by-line-and-section')
  async findByLineAndSection(@Query('line') line: string, @Query('section') section: string) {
    return this.employeeService.findByLineAndSection(line, section);
  }

  @Get('find-all')
  async findAllByLineAndSection(
    @Req() req: any,
    @Query('line') line: string,
    // @Query('departement') departement: string,
    @Query('section') section: string,
    @Query('division') division: string,
    @Query('site') site: string,
    @Query('skip') skip: number = 0,
    @Query('take') take: number = 50,
    @Query('year') year: number = new Date().getFullYear(),
    @Query('search') search: string = '',
  ) {

    const employees = await this.employeeService.getEmployeesWithBalances(line, "", section, division, site, +skip, +take, +year, req.session.user, search);
    return employees;
  }

  @Get('test')
  async test(
    @Req() req: any,
    @Query('line') line: string,
    @Query('departement') departement: string,
    @Query('section') section: string,
    @Query('division') division: string,
    @Query('site') site: string,
    @Query('skip') skip: number = 0,
    @Query('take') take: number = 50,
    @Query('year') year: number = new Date().getFullYear(),
  ) {
    const employees = await this.employeeService.getEmployeesWithBalances(line, departement, section, division, site, +skip, +take, +year, req.session.user, '');
    return employees;
  }

  @Get('new-employee')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.SUPERADMIN)
  @Render('new-employee')
  async newEmployee(
    @Req() req: any,
    @Query('line') line: string,
    @Query('departement') departement: string,
    @Query('error') error: string = '',
  ) {
    const allowedSites = this.getAllowedSites(req.session.user.site);
    const employees = await this.employeeService.getEmployees(line, departement);
    const KEYS = allowedSites.map(val => {
      // On cherche la clé dans l'objet Site qui possède cette valeur
      const key = (Object.keys(Site) as (keyof typeof Site)[]).find(
        k => Site[k] === val
      );
      return key;
    });
    return { title: "New Employee", employees, allowedSites, KEYS, error };
  }

  @Get('api/my-team/:managerMatricule')
  async getApiMyTeam(@Req() req: any, @Param('managerMatricule') matricule: string = '', @Query('search') search: string = '') {
    const user = await this.userService.findOneByMatricule(matricule)
    console.log("USER:", user)
    const employees = await this.employeeService.getMyTeam(user, search);
    return employees;
  }

  @Get('my-team')
  @UseGuards(RolesGuard)
  @Roles(UserRole.SUPERADMIN, UserRole.MANAGER)
  @Render('my-team')
  async getMyTeam(@Req() req: any, @Query('search') search: string = '') {
    const employees = await this.employeeService.getMyTeam(req.session.user, search);
    return { title: "My Team", employees, search };
  }

  @Get('no-manager')
  async getNoManager(@Req() req: any, @Query('search') search: string) {
    // const employees = await this.employeeService.getNoManager(req.session.user.site, search);
    const employees = await this.employeeService.getNoManager(req.session.user.site, search);
    return employees;
  }

  @Get('assign-manager')
  @UseGuards(RolesGuard)
  @Roles(UserRole.SUPERADMIN, UserRole.ADMIN)
  // @Render('test')
  @Render('employee-assign')
  async assignManager(@Req() req: any) {
    const employees = await this.employeeService.getNoManager(req.session.user.site, "");
    const managers = await this.userService.findAllManagers(req.session.user.site);
    return { title: "Assign Manager", employees, managers };
  }

  @Post('assign-manager')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.SUPERADMIN)
  async assignManagerPost(@Body() body: any, @Res() res: express.Response, @Req() req: any) {
    await this.employeeService.assignManager(body.managerId, body.employeeIds);
    await this.historyService.create({
      reason: HistoryReason.EMPLOYEE,
      message: "Assign manager by " + req.session.user.firstName + " " + req.session.user.name,
      created_by: req.session.user.matricule,
    });
    return res.redirect('/employee/assign-manager');
  }

  @Get('assigned-employees/:managerId')
  async getAssignedEmployees(@Req() req: any, @Param('managerId') managerId: string) {
    const employees = await this.employeeService.getAssignedEmployees(managerId);
    return employees;
  }

  @Post('new-employee')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.SUPERADMIN)
  async newEmployeePost(@Body() body: any, @Res() res: express.Response, @Req() req: any) {
    await this.employeeService.create(body, res, req);
  }

  @Get('import-master-file')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.SUPERADMIN)
  @Render('import-master-file')
  async importMasterFile(@Req() req: any) {
    return { title: "Import Master File", error: req.query.error };
  }

  @Post('import-master-file')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.SUPERADMIN)
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
    }),
  )
  async import(
    @Body() body: any,
    @UploadedFile() file: Express.Multer.File,
    @Res() res: express.Response,
    @Req() req: any,
  ) {

    try {
      const workbook = XLSX.read(file.buffer, { type: 'buffer' });
      const worksheet = workbook.Sheets[workbook.SheetNames[0]];

      const rows: any[] = XLSX.utils.sheet_to_json(worksheet);
      await this.employeeService.processExcelBuffer(file);

      // 🎯 Sélectionner uniquement certains champs
      const filtered = rows.map(row => ({
        matricule: "" + row['Emp Id'],
        manager: "" + row['Manager']
      }));

      // ❗ ignorer lignes vides
      const cleanData = filtered.filter(x => x.matricule);

      for (const data of cleanData) {
        await this.employeeService.updateManager(data);
      }
      await this.historyService.create({
        reason: HistoryReason.EMPLOYEE,
        message: "Import manager by " + req.session.user.firstName + " " + req.session.user.name,
        created_by: req.session.user.matricule,
      });

      // 🎯 Sélectionner uniquement certains champs
      const rolesFiltered = rows
        // .filter(row => {
        //   return row['Role'] != 'undefined';
        // })
        .map(row => ({
          matricule: "" + row['Emp Id'],
          role: "" + row['Role'],
          email: "" + row['Email'],
        }));

      // ❗ ignorer lignes vides
      const cleanDataRole = rolesFiltered.filter(x => x.matricule);

      for (const data of cleanDataRole) {
        if (data.role !== 'undefined') {
          const u = await this.userService.findOneByMatricule(data.matricule);
          const employee = await this.employeeService.findOneByMatricule(data.matricule);
          if (!u && employee) {
            const salt = await bcrypt.genSalt(10);
            const user = new User();
            user.email = data.email;
            user.role = data.role as UserRole;
            user.employee = employee;
            // user.site = employee.site as Site;
            const hashedPassword = await bcrypt.hash(data.matricule, salt);
            user.password = hashedPassword;
            await this.userService.save(user);
          }

          // await this.employeeService.updateRole(data);
        }
      }
      await this.historyService.create({
        reason: HistoryReason.EMPLOYEE,
        message: "Import role by " + req.session.user.firstName + " " + req.session.user.name,
        created_by: req.session.user.matricule,
      });

      // 🎯 Sélectionner uniquement certains champs
      // const filtered2 = rows.map(row => ({
      //   matricule: "" + row['Emp Id'],
      //   app_password: "" + row['App password'],
      //   onehr_password: "" + row['Onehr password']
      // }));

      // // ❗ ignorer lignes vides
      // const cleanData2 = filtered2.filter(x => x.matricule);

      // for (const data of cleanData2) {
      //   await this.employeeService.updatePassword(data);
      // }
      // await this.historyService.create({
      //   reason: HistoryReason.EMPLOYEE,
      //   message: "Import password send by " + req.session.user.firstName + " " + req.session.user.name,
      //   created_by: req.session.user.matricule,
      // });
      await this.historyService.create({
        reason: HistoryReason.EMPLOYEE,
        message: "Import master file by " + req.session.user.firstName + " " + req.session.user.name,
        created_by: req.session.user.matricule,
      });
      res.redirect(`/`);
    } catch (error) {
      console.log(error);
      res.redirect(`/employee/import-master-file?error=${encodeURIComponent(error.message)}`);
    }
  }

  // @UseGuards(RolesGuard)
  // @Roles(UserRole.ADMIN, UserRole.SUPERADMIN)
  // @Post()
  // create(@Body() createEmployeeDto: CreateEmployeeDto) {
  //   return this.employeeService.create(createEmployeeDto);
  // }

  @Post('employee-with-balances')
  async find(@Body() body: any) {
    const result = await this.employeeService.getEmployeeWithBalances(body.matricule, body.date);
    const employee = result.data[0]
    return employee;
    // return this.employeeService.getEmployeeBalanceAtDate(body.matricule, new Date(body.date));
  }

  @Get()
  findAll() {
    return this.employeeService.findAll();
  }

  @Get(':matricule')
  async findOne(
    @Param('matricule') matricule: string,
    @Res() res: Response
  ) {
    const employee = await this.employeeService.findOneByMatricule(matricule);

    if (!employee) {
      return res.status(404).send({
        message: "Employee not found"
      });
    }

    const employeeWithBalance =
      await this.employeeService.getEmployeeWithBalances(
        employee.matricule,
        new Date()
      );

    const emp = await this.employeeService.addUserData(
      employeeWithBalance.data[0]
    );

    return res.status(200).send(emp);
  }

  // @Post('certificate-request')
  // certificateRequest(@Body('matricule') matricule: string, @Body('site') site: string, @Body('employee_name') employee_name: String, @Body('employee_classification') classification: String, @Body('employee_job_title') job_post: String, @Body('contract_start_date') contract_start_date: Date, @Body('contract_end_date') DOE: Date, @Body('contrat_type') contrat_type: String) {
  //   const bd = { matricule: matricule, site: site, classification: classification, job_post: job_post, DOE: DOE, contrat_type: contrat_type }
  //   console.log("BODY:", bd);
  //   return bd
  // }

  @Post('synchronize')
  async synchronize() {
    return this.employeeService.importEmployees();
  }

  @Post('advance-request')
  advanceRequest(@Body() body: any) {
    console.log("BODY:", body);
    return body
  }

  @Post('certificate-request')
  certificateRequest(@Body() body: CertificateRequestDto) {
    console.log("BODY:", body);
    return body
  }

  getRandomBoolean() {
    return Math.random() < 0.5;
  }

  @Post('advance/elligibility')
  advanceElligibility(@Body() body: any) {
    console.log("BODY:", body);
    var amount = 60000
    if (body.advanceType == 'Avance sakafo') amount = 60000
    if (body.advanceType == 'Avance quinzaine') amount = 40000
    const elligible = this.getRandomBoolean()
    console.log("ELLIGIBILITY:", elligible);

    var response
    if (elligible) {
      response = { elligibility: true, amount: amount }
    } else {
      response = { elligibility: false, reason: "AVANCE BANCAIRE" }
    }
    return response
  }

  // @UseGuards(RolesGuard)
  // @Roles(UserRole.ADMIN, UserRole.SUPERADMIN)
  @Patch(':id')
  update(@Param('id') id: string, @Body() updateEmployeeDto: UpdateEmployeeDto) {
    return this.employeeService.update(id, updateEmployeeDto);
  }

  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.SUPERADMIN)
  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.employeeService.remove(id);
  }

}
