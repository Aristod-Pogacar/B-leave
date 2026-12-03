import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { SecurityAccount } from './entities/security-account.entity';
import { SecurityAccountService } from './security-account.service';
import { SecurityAccountController } from './security-account.controller';
import { SecurityAuthGuard } from 'src/security-auth/security-auth.guard';
import { SecurityAdminGuard } from 'src/security-auth/security-admin.guard';
import { SuperAdminSecurityAccountController } from './superadmin-security-account.controller';
import { SecurityAccountPageController } from './security-account-page.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([SecurityAccount]),
  ],

  controllers: [
    SecurityAccountController,
    SuperAdminSecurityAccountController,
    SecurityAccountPageController
  ],

  providers: [
    SecurityAccountService,
    SecurityAuthGuard,
    SecurityAdminGuard,
  ],

  exports: [
    SecurityAccountService,
  ],
})
export class SecurityAccountModule { }