import { Controller, Get, Post, Body, Patch, Param, Delete, Render, UseGuards, Res, Req, Query } from '@nestjs/common';
import { UserService } from './user.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { AuthGuard } from '../auth/auth.guard';
import { UserRole, Site, User } from './entities/user.entity';
import { RolesGuard } from './role.guard';
import { Roles } from './role.decorator';
import { AuthService } from '../auth/auth.service';
import { HistoryService } from '../history/history.service';
import { HistoryReason } from '../history/entities/history.entity';
import * as bcrypt from 'bcrypt';

@Controller('user')
export class UserController {
  constructor(
    private readonly userService: UserService,
    private readonly authService: AuthService,
    private readonly historyService: HistoryService,
  ) { }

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

  @Post('save-password')
  async saveMyPassword(@Body() body: any, @Res() res: any, @Req() req: any) {
    const user = await this.userService.findOne(req.session.user.id);
    if (!user) {
      return res.redirect('/');
    }
    // console.log("BODY", body);
    if (body.newPassword != body.confirmPassword) {
      const userSite = req.session.user.site;
      const sites = this.getAllowedSitesForNewUsers(userSite)
      const allowedKeys = this.enumAllowed(userSite);
      return res.render('edit-password', {
        title: 'Edit password',
        user: user,
        userRole: UserRole,
        sites: sites,
        allowedKeys: allowedKeys,
        error: 'New password and confirm password do not match'
      });
    }
    const match = await bcrypt.compare(body.actualPassword, user.password);
    if (!match) {
      const userSite = req.session.user.site;
      const sites = this.getAllowedSitesForNewUsers(userSite)
      const allowedKeys = this.enumAllowed(userSite);
      return res.render('edit-password', {
        title: 'Edit password',
        user: user,
        userRole: UserRole,
        sites: sites,
        allowedKeys: allowedKeys,
        error: 'Actual password do not match'
      });
    }
    await this.userService.updatePassword(req.session.user.id, body);
    await this.historyService.create({
      reason: HistoryReason.USER,
      message: "Password changed for " + user.employee?.firstname + " " + user.employee?.name + " by " + req.session.user.employee?.firstname + " " + req.session.user.employee?.name,
      created_by: req.session.user.employee?.matricule,
    });
    return res.redirect('/user/my-profil?success=true');
  }

  @Post('connect-admin-user')
  async connectAdminUser(@Req() req: any, @Res() res: any, @Body() body: any) {
    const user = await this.authService.validateUser(
      body.email,
      body.password,
    );
    // console.log("USER", user)

    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    req.session.user = user;

    return res.status(200).json({ success: true });
  }

  @Post('get-login-admin')
  async getLoginAdmin(@Res() res: any, @Body() body: any) {
    // console.log("BODY", body)
    const user = await this.authService.getEmailOrMatricule(
      body.login,
    );
    // console.log("USER", user)

    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    return res.status(200).json({ success: true });
  }

  @Get('get-all-managers')
  @UseGuards(AuthGuard)
  @UseGuards(RolesGuard)
  @Roles(UserRole.SUPERADMIN)
  async getAllManagers(@Req() req: any) {
    return this.userService.findAllManagers(req.session.user.site);
  }

  @Get('search-manager')
  // @UseGuards(AuthGuard)
  // @UseGuards(RolesGuard)
  // @Roles(UserRole.ADMIN, UserRole.SUPERADMIN, UserRole.PAYROLL)
  async searchManager(@Req() req: any, @Query('search') search: string) {
    // return await this.userService.searchManager(Site.MADA, search);
    return await this.userService.searchManager(req.session.user.site, search);
  }

  @UseGuards(AuthGuard)
  @UseGuards(RolesGuard)
  @Roles(UserRole.SUPERADMIN)
  @Get('list')
  @Render('users')
  async getList(@Req() req: any) {
    const admin = await this.userService.getAdminUser()
    const baseusers = await this.userService.findAll()
    const users = [admin, ...baseusers]
    const userSite = req.session.user.site;
    const sites = this.getAllowedSitesForNewUsers(userSite)
    const allowedKeys = this.enumAllowed(userSite);
    const KEYS = Object.values(Site).map(val => {
      // On cherche la clé dans l'objet Site qui possède cette valeur
      const key = (Object.keys(Site) as (keyof typeof Site)[]).find(
        k => Site[k] === val
      );
      return key;
    });
    // console.log("KEYS", KEYS)
    // console.log("SITES", Site)
    // console.log("AllValues", Object.values(Site))
    return {
      users: users,
      title: 'Users',
      userRole: UserRole,
      site: Site,
      allValues: Object.values(Site),
      allowedSites: sites,
      keys: KEYS
    };
  }

  @UseGuards(AuthGuard)
  @UseGuards(RolesGuard)
  @Roles(UserRole.SUPERADMIN)
  @Get('new-user')
  @Render('new-user')
  async getNewUser(@Req() req: any) {
    const userSite = req.session.user.site;
    const sites = this.getAllowedSitesForNewUsers(userSite)
    const allowedKeys = this.enumAllowed(userSite);
    return {
      title: 'New user',
      userRole: UserRole,
      sites: sites,
      allowedKeys: allowedKeys
    };
  }

  @UseGuards(RolesGuard)
  @Roles(UserRole.SUPERADMIN)
  @Post('new-user')
  async register(@Body() body, @Req() req: any, @Res() res: any) {
    if (body.password !== body.confirmPassword) {
      const userSite = req.session.user.site;
      const sites = this.getAllowedSitesForNewUsers(userSite)
      const allowedKeys = this.enumAllowed(userSite);
      return res.render('new-user', {
        title: 'New user',
        userRole: UserRole,
        sites: sites,
        allowedKeys: allowedKeys,
        error: 'Passwords do not match'
      });
    }
    if (body.phone == null || body.phone == undefined || body.phone == '') {
      const userSite = req.session.user.site;
      const sites = this.getAllowedSitesForNewUsers(userSite)
      const allowedKeys = this.enumAllowed(userSite);
      return res.render('new-user', {
        title: 'New user',
        userRole: UserRole,
        sites: sites,
        allowedKeys: allowedKeys,
        error: 'Phone number is required'
      });
    }
    if (body.employee == null || body.employee == undefined || body.employee == '' || body.employeeSearch == null || body.employeeSearch == undefined || body.employeeSearch == '') {
      const userSite = req.session.user.site;
      const sites = this.getAllowedSitesForNewUsers(userSite)
      const allowedKeys = this.enumAllowed(userSite);
      return res.render('new-user', {
        title: 'New user',
        userRole: UserRole,
        sites: sites,
        allowedKeys: allowedKeys,
        error: 'Employee is required'
      });
    }
    // console.log("BODY", body)
    const user = await this.userService.create(body);

    if (!user) {
      const userSite = req.session.user.site;
      const sites = this.getAllowedSitesForNewUsers(userSite)
      const allowedKeys = this.enumAllowed(userSite);
      return res.render('new-user', {
        title: 'New user',
        userRole: UserRole,
        sites: sites,
        allowedKeys: allowedKeys,
        error: 'Invalid credentials'
      });
    }
    await this.historyService.create({
      reason: HistoryReason.USER,
      message: "User " + user.employee?.firstname + " " + user.employee?.name + " created by " + req.session.user.employee?.firstname + " " + req.session.user.employee?.name,
      created_by: req.session.user.employee?.matricule,
    });

    return res.redirect('/user/list');
  }

  @UseGuards(AuthGuard)
  @UseGuards(RolesGuard)
  @Roles(UserRole.SUPERADMIN)
  @Get('delete-user/:id')
  @Render('delete-user')
  async deleteUser(@Param('id') id: string) {
    return {
      title: 'Delete user',
      userRole: UserRole,
      users: await this.userService.findOne(id)
    };
  }

  @UseGuards(AuthGuard)
  @UseGuards(RolesGuard)
  @Roles(UserRole.SUPERADMIN)
  @Post('delete-user/:id')
  async deleteTheUser(@Param('id') id: string, @Res() res: any, @Req() req: any) {
    const user = await this.userService.findOne(id);
    if (!user) {
      return res.redirect('/user/list');
    }
    this.userService.remove(id);
    await this.historyService.create({
      reason: HistoryReason.USER,
      message: "User " + user.employee?.firstname + " " + user.employee?.name + " deleted by " + req.session.user.employee?.firstname + " " + req.session.user.employee?.name,
      created_by: req.session.user.employee?.matricule,
    });
    return res.redirect('/user/list');
  }

  @UseGuards(AuthGuard)
  @UseGuards(RolesGuard)
  @Roles(UserRole.SUPERADMIN)
  @Get('edit-user/:id')
  @Render('edit-user')
  async editUser(@Param('id') id: string, @Req() req: any) {
    const userSite = req.session.user.site;
    return {
      title: 'Edit user',
      userRole: UserRole,
      users: await this.userService.findOne(id),
      site: this.getAllowedSitesForNewUsers(userSite)
    };
  }

  @UseGuards(AuthGuard)
  @UseGuards(RolesGuard)
  @Roles(UserRole.SUPERADMIN)
  @Post('edit-user/:id')
  async editTheUser(@Param('id') id: string, @Body() updateUserDto: UpdateUserDto, @Res() res: any, @Req() req: any) {
    const user = await this.userService.findOne(id);
    if (!user) {
      return res.redirect('/user/list');
    }
    this.userService.update(id, updateUserDto);
    await this.historyService.create({
      reason: HistoryReason.USER,
      message: "User " + user.employee?.firstname + " " + user.employee?.name + " updated by " + req.session.user.employee?.firstname + " " + req.session.user.employee?.name,
      created_by: req.session.user.employee?.matricule,
    });
    return res.redirect('/user/list');
  }

  @Get('my-profil')
  @UseGuards(AuthGuard)
  @UseGuards(RolesGuard)
  @Roles(UserRole.SUPERADMIN, UserRole.ADMIN, UserRole.HR_LEAD, UserRole.MANAGER, UserRole.PAYROLL, UserRole.HEAD_HR, UserRole.HR_MANAGER)
  @Render('my-profil')
  async getMyProfile(@Req() req: any) {
    return {
      title: 'My profile',
      user: req.session.user
    };
  }

  @Get('edit-profil')
  @UseGuards(AuthGuard)
  @Render('edit-profil')
  async editMyProfile(@Req() req: any) {
    return {
      title: 'Edit profile',
      user: req.session.user
    };
  }

  @Get('edit-password')
  @UseGuards(AuthGuard)
  @Render('edit-password')
  async editMyPassword(@Req() req: any) {
    return {
      title: 'Edit password',
      user: req.session.user
    };
  }

  @UseGuards(AuthGuard)
  @UseGuards(RolesGuard)
  @Roles(UserRole.SUPERADMIN, UserRole.ADMIN, UserRole.HR_LEAD, UserRole.MANAGER, UserRole.PAYROLL, UserRole.HEAD_HR, UserRole.HR_MANAGER)
  @Post('save-profile')
  async saveMyProfile(@Body() updateUserDto: UpdateUserDto, @Res() res: any, @Req() req: any) {
    const user = await this.userService.findOne(req.session.user.id);
    if (!user) {
      return res.redirect('/');
    }
    await this.userService.update(req.session.user.id, updateUserDto);
    const updatedUser = await this.userService.findOne(req.session.user.id);
    req.session.user = updatedUser;
    await this.historyService.create({
      reason: HistoryReason.USER,
      message: "User " + user.employee?.firstname + " " + user.employee?.name + " updated by " + req.session.user.employee?.firstname + " " + req.session.user.employee?.name,
      created_by: req.session.user.employee?.matricule,
    });
    return res.redirect('/user/my-profil?success=true');
  }

  @Post()
  create(@Body() createUserDto: CreateUserDto) {
    return this.userService.create(createUserDto);
  }

  @Get()
  findAll() {
    return this.userService.findAll();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.userService.findOne(id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() updateUserDto: UpdateUserDto) {
    return this.userService.update(id, updateUserDto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.userService.remove(id);
  }
}
