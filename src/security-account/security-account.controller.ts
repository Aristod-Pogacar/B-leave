import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Req,
  UseGuards,
  UnauthorizedException,
} from '@nestjs/common';

import * as express from 'express';

import { SecurityAccountService } from './security-account.service';

import { CreateSecurityAccountDto } from './dto/create-security-account.dto';
import { EditSecurityAccountDto } from './dto/update-security-account.dto';
import { LoginSecurityAccountDto } from './dto/login-security-account.dto';
import { SecurityAuthGuard } from 'src/security-auth/security-auth.guard';
import { SecurityAdminGuard } from 'src/security-auth/security-admin.guard';

@Controller('security-account')
export class SecurityAccountController {

  constructor(
    private readonly securityAccountService: SecurityAccountService,
  ) { }


  // CREATE
  @Post()
  @UseGuards(SecurityAuthGuard, SecurityAdminGuard)
  create(@Body() dto: CreateSecurityAccountDto) {
    return this.securityAccountService.create(dto);
  }


  // LOGIN
  @Post('login')
  async login(
    @Body() dto: LoginSecurityAccountDto,
    @Req() req: express.Request,
  ) {

    // Vérification des identifiants
    const account = await this.securityAccountService.login(
      dto.username,
      dto.password,
    );

    // Régénération de la session
    await new Promise<void>((resolve, reject) => {

      req.session.regenerate((err) => {

        if (err) {
          reject(err);
        } else {
          resolve();
        }

      });

    });

    // Enregistrement dans la session SecurityAccount
    req.session.securityAccount = {
      id: account.id,
      username: account.username,
      name: account.name,
      firstname: account.firstname,
      role: account.role,
      email: account.email,
      telephone: account.telephone,
    };

    // Sauvegarde de la session
    await new Promise<void>((resolve, reject) => {

      req.session.save((err) => {

        if (err) {
          reject(err);
        } else {
          resolve();
        }

      });

    });

    return {
      message: 'Connexion réussie.',
      account: {
        id: account.id,
        username: account.username,
        name: account.name,
        firstname: account.firstname,
        email: account.email,
        telephone: account.telephone,
        role: account.role,
      },
    };
  }


  // LOGOUT
  @Post('logout')
  async logout(@Req() req: express.Request) {

    await new Promise<void>((resolve, reject) => {

      if (!req.session) {
        return resolve();
      }

      req.session.destroy((err) => {

        if (err) {
          reject(err);
        } else {
          resolve();
        }

      });

    });

    return {
      message: 'Déconnexion réussie.',
    };
  }


  // SESSION COURANTE
  @Get('me')
  me(@Req() req: express.Request) {

    if (!req.session.securityAccount) {
      throw new UnauthorizedException('Session expirée.');
    }

    return {
      account: req.session.securityAccount,
    };
  }

  // FIND ALL
  @Get()
  @UseGuards(SecurityAuthGuard, SecurityAdminGuard)
  findAll() {
    return this.securityAccountService.findAll();
  }


  // FIND ONE
  @Get(':id')
  @UseGuards(SecurityAuthGuard, SecurityAdminGuard)
  findOne(@Param('id') id: string) {
    return this.securityAccountService.findOne(id);
  }


  // UPDATE
  @Patch(':id')
  @UseGuards(SecurityAuthGuard, SecurityAdminGuard)
  update(
    @Param('id') id: string,
    @Body() dto: EditSecurityAccountDto,
  ) {
    return this.securityAccountService.update(id, dto);
  }


  // REMOVE
  @Delete(':id')
  @UseGuards(SecurityAuthGuard, SecurityAdminGuard)
  remove(@Param('id') id: string) {
    return this.securityAccountService.remove(id);
  }

}