import {
    Controller,
    Post,
    Body,
    UseGuards,
} from '@nestjs/common';

import { SecurityAccountService } from './security-account.service';

import { CreateSecurityAccountDto } from './dto/create-security-account.dto';
import { SuperAdminGuard } from 'src/superadmin/superadmin.guard';

@Controller('superadmin/security-accounts')
@UseGuards(SuperAdminGuard)
export class SuperAdminSecurityAccountController {

    constructor(
        private readonly securityAccountService: SecurityAccountService,
    ) { }

    // CREER UN ADMINISTRATEUR
    @Post()
    createAdmin(
        @Body() dto: CreateSecurityAccountDto,
    ) {
        return this.securityAccountService.createAdmin(dto);
    }

}