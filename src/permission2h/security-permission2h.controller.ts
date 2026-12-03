import {
    Controller,
    Get,
    Patch,
    Param,
    Body,
    Query,
    Req,
    UseGuards,
    BadRequestException,
    Delete,
} from "@nestjs/common";

import { SecurityPermission2hService } from "./security-permission2h.service";
import { UpdateSecurityPermission2hDto } from "./dto/update-security-permission2h.dto";
import { SecurityAuthGuard } from "src/security-auth/security-auth.guard";
import { SecurityAdminGuard } from "src/security-auth/security-admin.guard";

@Controller("security-permission2h")
@UseGuards(SecurityAuthGuard)
export class SecurityPermission2hController {

    constructor(
        private readonly service: SecurityPermission2hService
    ) { }

    // Liste des permissions par date
    @Get()
    findByDate(@Query("date") date: string) {
        if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
            throw new BadRequestException(
                "A valid date is required (YYYY-MM-DD)"
            );
        }

        return this.service.findByDate(date);
    }

    // Détails d'une permission
    @Get(":id")
    findOne(@Param("id") id: string) {
        return this.service.findOne(id);
    }

    // Enregistrer la sortie
    @Patch(":id/exit")
    recordExit(
        @Param("id") id: string,
        @Body() dto: UpdateSecurityPermission2hDto,
        @Req() req: any
    ) {
        return this.service.recordExit(
            id,
            req.session.securityAccount.id,
            dto.time
        );
    }

    // Enregistrer le retour
    @Patch(":id/return")
    recordReturn(
        @Param("id") id: string,
        @Body() dto: UpdateSecurityPermission2hDto,
        @Req() req: any
    ) {
        return this.service.recordReturn(
            id,
            req.session.securityAccount.id,
            dto.time
        );
    }

    // Suppression réservée aux administrateurs
    @Delete(":id")
    @UseGuards(SecurityAdminGuard)
    remove(@Param("id") id: string) {
        return this.service.remove(id);
    }
}
