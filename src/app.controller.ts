import { Body, Controller, Get, Post, Query, Render, Req, Res, UseGuards } from '@nestjs/common';
import { AppService } from './app.service';
import * as express from 'express';
import { AuthService } from './auth/auth.service';
import { SuperAdminGuard } from './superadmin/superadmin.guard';
import { UserService } from './user/user.service';
import { Site, UserRole } from './user/entities/user.entity';
import { RolesGuard } from './user/role.guard';
import { Roles } from './user/role.decorator';
import { EmployeeService } from './employee/employee.service';
import { AuthGuard } from './auth/auth.guard';
import { I18n, I18nContext } from 'nestjs-i18n';
import { LeaveService } from './leave/leave.service';
import { SmiaOstieService } from './smia_ostie/smia_ostie.service';
import { HistoryReason } from './history/entities/history.entity';
import * as bcrypt from 'bcrypt';
import { HistoryService } from './history/history.service';
import { ApiAuthGuard } from './auth/api-auth.guard';

@Controller()
export class AppController {
  constructor(
    private readonly appService: AppService,
    private readonly authService: AuthService,
    private readonly userService: UserService,
    private readonly employeeService: EmployeeService,
    private readonly leaveService: LeaveService,
    private readonly smiaOstieService: SmiaOstieService,
    private readonly historyService: HistoryService,
  ) { }

  obtenirDateReference = () => {
    const d = new Date();
    const jourSemaine = d.getDay();

    if (jourSemaine === 1) { // Nous sommes lundi
      d.setDate(d.getDate() - 3); // On recule de 3 jours pour tomber sur vendredi
    } else {
      d.setDate(d.getDate() - 1); // Sinon, on prend juste hier
    }

    return d;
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

  @UseGuards(AuthGuard)
  @Get()
  // @Render('index')
  async getHello(
    @I18n() i18n: I18nContext,
    @Req() req: any,
    @Res() res: express.Response,
    @Query('search') search: string = '',
    @Query('page') page: number = 1,
    @Query('startDate') startDate: string = new Date().toISOString().split('T')[0],
    @Query('endDate') endDate: string = new Date().toISOString().split('T')[0],
  ) {
    if (req.session.user.role == UserRole.RECEPTIONNIST) {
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
      return res.render('reception', {
        title: 'Accueil',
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
      })
    }
    const date = new Date();
    const activeEmployees = await this.employeeService.getActiveEmployeesNotOnLeave(date);
    const onLeaveEmployees = await this.employeeService.getEmployeesOnLeave(date);
    const totalEmployees = activeEmployees + onLeaveEmployees;

    const dateRef = this.obtenirDateReference();
    const activeEmployeesRef = await this.employeeService.getActiveEmployeesNotOnLeave(dateRef);
    const employeesBySection = await this.employeeService.getEmployeeCountBySection();
    const diff = activeEmployees - activeEmployeesRef;

    const { currentRate, lastRate, variation } = await this.leaveService.getMonthlyAbsenceRate();

    let status = 'neutral';
    if (diff > 0) {
      status = 'positive';
    } else if (diff < 0) {
      status = 'negative';
    }

    const { ongoingLeaves, approvedLeaves, totalLeaves, approvalRate } = await this.leaveService.getLeavesStatsCurrentMonth();
    const { pendingLeaves, totalLeaves: totalLeaves2, pendingRate } = await this.leaveService.getPendingLeavesStats();

    const monthlyStats = await this.leaveService.getAbsenceByMonth(date.getFullYear());

    const leaveTypes = await this.leaveService.getLeaveTypesDistribution();

    const leaveStatus = await this.leaveService.getLeaveStatusStats();

    const managerStats = await this.leaveService.getAbsenceByManager();

    const sectionStats = await this.leaveService.getAbsenceBySection();

    const medicalStats = await this.smiaOstieService.getMedicalRateBySectionToday();

    const medicalByManagerStats = await this.smiaOstieService.getMedicalConsultationByManager();

    const absenceRateBySection = await this.leaveService.getMonthlyLeaveDistributionBySection();

    const monthlyGlobalAbsenceRate = await this.leaveService.getMonthlyGlobalAbsenceRate();

    const ongoingLeavesBySection = await this.leaveService.getOngoingLeavesBySection();

    const pendingLeavesBySection = await this.leaveService.getPendingLeavesBySection();

    const userStats = await this.userService.getUsersDashboardStats();
    const allowedSites = this.getAllowedSites(req.session.user.site);
    const departementList = await this.employeeService.findAllDepartments()
    const divisionList = await this.employeeService.findAllDivisions()
    const sectionList = await this.employeeService.findAllSections()
    const lineList = await this.employeeService.findAllLines()
    const KEYS = allowedSites.map(val => {
      const key = (Object.keys(Site) as (keyof typeof Site)[]).find(
        k => Site[k] === val
      );
      return key;
    });

    return res.render('index', { t: (key: string) => i18n.t(key), title: 'Dashboard', activeEmployees, onLeaveEmployees, totalEmployees, diff, status, currentRate, lastRate, variation, ongoingLeaves, approvedLeaves, totalLeaves, approvalRate, pendingLeaves, totalLeaves2, pendingRate, monthlyStats, leaveTypes, leaveStatus, managerStats, sectionStats, medicalStats, medicalByManagerStats, userStats, departementList, divisionList, sectionList, lineList, KEYS, allowedSites, employeesBySection, absenceRateBySection, monthlyGlobalAbsenceRate, ongoingLeavesBySection, pendingLeavesBySection });
  }

  @Get('login')
  @Render('login')
  async getLogin(@I18n() i18n: I18nContext, @Req() req: any, @Res({ passthrough: true }) res: any) {
    if (req.session.user) {
      return res.redirect('/');
    }
    return { t: (key: string) => i18n.t(key), title: 'Login' };
  }

  private getAllowedSitesForNewUsers(userSite: string): string[] {

    if (userSite === Site.MADA) {
      return [Site.ABE1, Site.ABE2, Site.ANTSIRABE, Site.TANA, Site.MADA]; // pas de filtre
    }

    if (userSite === Site.REGIONAL) {
      return [Site.ABE1, Site.ABE2, Site.ANTSIRABE, Site.TANA, Site.MADA, Site.MRU]; // pas de filtre
    }

    if (userSite === Site.ANTSIRABE) {
      return [Site.ABE1, Site.ABE2, Site.ANTSIRABE];
    }

    return [userSite];
  }

  private enumAllowed(userSite: string): (keyof typeof Site)[] {
    let values: Site[] = [];

    // 1. On définit d'abord les VALEURS autorisées
    if (userSite === Site.MADA) {
      values = [Site.ABE1, Site.ABE2, Site.ANTSIRABE, Site.TANA, Site.MADA];
    } else if (userSite === Site.ANTSIRABE) {
      values = [Site.ABE1, Site.ABE2, Site.ANTSIRABE];
    } else {
      values = [userSite as Site];
    }

    // 2. On transforme ces valeurs en CLES (le nom de l'enum)
    return values.map(val => {
      // On cherche la clé dans l'objet Site qui possède cette valeur
      const key = (Object.keys(Site) as (keyof typeof Site)[]).find(
        k => Site[k] === val
      );
      return key!; // Le '!' indique à TS qu'on est sûr de trouver la clé
    });
  }

  @UseGuards(ApiAuthGuard)
  @Post('api/edit-password')
  async saveMyPassword(@Body() body: { actualPassword: string, newPassword: string, confirmPassword: string }, @Res() res: express.Response, @Req() req: any) {
    console.log("EDIT PASSWORD:", body);

    if (!req.session.user) return res.status(404).send({ message: "User not found" });
    const user = await this.userService.findOne(req.session.user.id);
    if (!user) {
      return res.status(404).send({ message: "User not found" });
    }
    // console.log("BODY", body);
    if (body.newPassword != body.confirmPassword) {
      return res.status(400).send({ message: "New password and confirm password do not match" });
    }
    const match = await bcrypt.compare(body.actualPassword, user.password);
    if (!match) {
      return res.status(400).send({ message: "Actual password do not match" });
    }
    await this.userService.updatePassword(req.session.user.id, body);
    await this.historyService.create({
      reason: HistoryReason.USER,
      message: "Password changed for " + user.employee?.firstname + " " + user.employee?.name + " by " + req.session.user.employee?.firstname + " " + req.session.user.employee?.name,
      created_by: req.session.user.employee?.matricule,
    });
    return res.status(200).send({ message: "Password updated successfully" });
  }

  @Post('api/register')
  async registerApi(@Body() body, @Res() res: express.Response) {
    console.log("BODY:", body);
    const userTest = await this.userService.findOneByMatricule(body.matricule)
    if (userTest) return res.status(400).send({ message: "User with the same matricule already exists." });
    const user = await this.userService.createEmployee(body)
    return res.status(200).send(user);
  }

  @Post('api/login')
  async loginApi(@I18n() i18n: I18nContext, @Body() body, @Req() req: any, @Res() res: express.Response) {
    console.log("API LOGIN:", body);

    const user = await this.authService.validateUser(
      body.email,
      body.password,
    );

    if (!user) {
      const message = 'Invalid credentials'
      console.log("message:", message);
      // return res.render('login', { error: 'Invalid credentials', t: (key: string) => i18n.t(key), title: 'Login' });
      return res.status(400).send({ error: message });
    }

    req.session.user = user;
    const message = `User ${user.employee?.firstname} logged on`
    console.log("message:", message);

    return res.status(200).send(req.session);
  }

  @UseGuards(AuthGuard)
  @Post('api/logout')
  async logoutApi(@Req() req: any, @Res() res: express.Response) {
    req.session.destroy();
    return res.status(200).send({ message: "User logged out." });
  }

  @Post('login')
  async login(@I18n() i18n: I18nContext, @Body() body, @Req() req: any, @Res() res: any) {
    const user = await this.authService.validateUser(
      body.email,
      body.password,
    );

    if (!user) {
      return res.render('login', { error: 'Invalid credentials', t: (key: string) => i18n.t(key), title: 'Login' });
    }

    req.session.user = user;

    return res.redirect('/');
  }

  // @UseGuards(AuthGuard)
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.SUPERADMIN)
  @Get('register')
  @Render('register')
  getRegister(): { title: string; UserRole: typeof UserRole; } {
    return { title: 'Register', UserRole: UserRole };
  }

  // @UseGuards(AuthGuard)
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.SUPERADMIN)
  @Post('register')
  async register(@Body() body, @Req() req: any, @Res() res: any) {
    if (body.password !== body.confirmPassword) {
      return res.render('register', { error: 'Passwords do not match' });
    }
    const user = await this.userService.create(body);

    if (!user) {
      return res.render('register', { error: 'Invalid credentials' });
    }

    return res.redirect('/user/list');
  }

  @UseGuards(AuthGuard)
  @Get('logout')
  async logout(@Req() req: any, @Res() res: any) {
    req.session.destroy();
    return res.redirect('/login');
  }

  @Get("test")
  async test(@Req() req: any, @Res() res: any) {
    return res.render('import-test', { title: 'Test' });
  }
}
