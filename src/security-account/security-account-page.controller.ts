
import {
    Controller,
    Get,
    Post,
    Param,
    Body,
    Res,
    UseGuards,
    NotFoundException,
    Render,
    Req,
} from '@nestjs/common';

import * as express from 'express';

import { SecurityAccountService } from './security-account.service';
import { CreateSecurityAccountDto } from './dto/create-security-account.dto';
import { SuperAdminGuard } from 'src/superadmin/superadmin.guard';
import { Site, UserRole } from 'src/user/entities/user.entity';
import { CreateSecurityAccountPageDto } from './dto/create-security-account-page.dto';
import { SecurityRole } from './entities/security-account.entity';

@Controller('superadmin/security-accounts')
@UseGuards(SuperAdminGuard)
export class SecurityAccountPageController {

    constructor(
        private readonly securityAccountService: SecurityAccountService,
    ) { }

    private getAllowedSitesForNewUsers(userSite: string): string[] {

        if (userSite === Site.MADA) {
            return [Site.ABE1, Site.ABE2, Site.TANA]; // pas de filtre
        }

        if (userSite === Site.REGIONAL) {
            return [Site.ABE1, Site.ABE2, Site.TANA, Site.MRU]; // pas de filtre
        }

        if (userSite === Site.ANTSIRABE) {
            return [Site.ABE1, Site.ABE2];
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

    // LISTE DES COMPTES
    @Get()
    @Render('security-users-list')
    async list(@Res() res: express.Response, @Req() req: express.Request) {
        const userSite = req.session.user.site;

        const securityAccounts =
            await this.securityAccountService.findAllActive();
        const KEYS = Object.values(Site).map(val => {
            // On cherche la clé dans l'objet Site qui possède cette valeur
            const key = (Object.keys(Site) as (keyof typeof Site)[]).find(
                k => Site[k] === val
            );
            return key;
        });
        const sites = this.getAllowedSitesForNewUsers(userSite)
        return {
            securityAccounts,
            title: 'Security users',
            userRole: SecurityRole,
            site: Site,
            allValues: Object.values(Site),
            allowedSites: sites,
            keys: KEYS
        };
    }


    // FORMULAIRE DE CREATION
    @Get('new')
    @Render('new-security-user')
    new(@Res() res: express.Response, @Req() req: express.Request) {
        const userSite = req.session.user.site;
        const sites = this.getAllowedSitesForNewUsers(userSite)
        const allowedKeys = this.enumAllowed(userSite);
        return {
            title: 'New security user',
            userRole: SecurityRole,
            sites: sites,
            allowedKeys: allowedKeys
        };
    }


    // CREATION
    @Post('new')
    async create(
        @Body() dto: CreateSecurityAccountPageDto,
        @Req() req: express.Request,
        @Res() res: express.Response,
    ) {
        const userSite = req.session.user.site;
        const sites = this.getAllowedSitesForNewUsers(userSite)
        const allowedKeys = this.enumAllowed(userSite);
        console.log("BODY:", dto);


        try {

            // Vérifier les mots de passe
            const { confirmPassword, ...accountDto } = dto as any;

            if (dto.password !== confirmPassword) {
                return res.status(400).render('new-security-user', {
                    title: 'New user',
                    userRole: SecurityRole,
                    sites: sites,
                    allowedKeys: allowedKeys,
                    error: 'Passwords do not match.',
                });
            }

            // Création du compte
            await this.securityAccountService.createBySuperAdmin({
                ...accountDto,
                site: accountDto.site as Site
            });

            return res.redirect(
                '/superadmin/security-accounts',
            );

        } catch (error) {
            return res.render('new-security-user', {
                title: 'New user',
                userRole: SecurityRole,
                sites: sites,
                allowedKeys: allowedKeys,
                error: error.message || 'Unable to create account.'
            });

        }
    }


    // DETAILS
    @Get(':id')
    @Render('security-user-details')
    async details(
        @Param('id') id: string,
        @Res() res: express.Response,
    ) {

        const securityAccount =
            await this.securityAccountService.findOneForManagement(id);

        if (!securityAccount) {
            throw new NotFoundException('Security account not found.');
        }

        return {
            title: 'Security user details',
            securityAccount,
        }
    }


    // CONFIRMATION DE SUPPRESSION
    @Get('delete/:id')
    @Render('delete-security-user')
    async deleteConfirmation(
        @Param('id') id: string,
        @Res() res: express.Response,
    ) {

        const securityAccount =
            await this.securityAccountService.findOneForManagement(id);

        if (!securityAccount) {
            throw new NotFoundException('Security account not found.');
        }

        return {
            title: 'Delete security user',
            securityAccount,
        };
    }


    // SUPPRESSION
    @Post('delete/:id')
    async remove(
        @Param('id') id: string,
        @Res() res: express.Response,
    ) {

        await this.securityAccountService.desactivate(id);

        return res.redirect(
            '/superadmin/security-accounts',
        );
    }

}
