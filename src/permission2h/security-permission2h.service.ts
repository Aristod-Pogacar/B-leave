
import {
    Injectable,
    NotFoundException,
    BadRequestException,
    ForbiddenException
} from "@nestjs/common";

import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { Permission2h } from "./entities/permission2h.entity";
import { SecurityAccount } from "src/security-account/entities/security-account.entity";
import { LeaveStatus } from "src/leave/entities/leave.entity";

@Injectable()
export class SecurityPermission2hService {

    constructor(
        @InjectRepository(Permission2h)
        private readonly permissionRepository: Repository<Permission2h>,

        @InjectRepository(SecurityAccount)
        private readonly securityAccountRepository: Repository<SecurityAccount>,
    ) { }

    async findOne(id: string) {
        const permission = await this.permissionRepository.findOne({
            where: { id },
            relations: [
                'employee',
                'exitSecurityAccount',
                'returnSecurityAccount'
            ]
        });

        if (!permission) {
            throw new NotFoundException("Permission not found");
        }

        return permission;
    }
    // Liste des permissions d'une date
    async findByDate(date: string) {

        return this.permissionRepository
            .createQueryBuilder("p")
            .leftJoinAndSelect("p.employee", "employee")
            .leftJoinAndSelect("p.exitSecurityAccount", "exitAgent")
            .leftJoinAndSelect("p.returnSecurityAccount", "returnAgent")
            .where("CONVERT(date, p.date) = :date", { date })
            .andWhere("p.status = :status", {
                status: LeaveStatus.APPROVED
            })
            .orderBy("p.expectedStartTime", "ASC")
            .getMany();
    }

    // Enregistrement de l'heure réelle de sortie
    async recordExit(
        permissionId: string,
        securityAccountId: string,
        time: string
    ) {

        const permission = await this.permissionRepository.findOne({
            where: { id: permissionId }
        });

        if (!permission) {
            throw new NotFoundException("Permission not found");
        }

        if (permission.status !== LeaveStatus.APPROVED) {
            throw new ForbiddenException("This permission is not approved");
        }

        const account = await this.securityAccountRepository.findOne({
            where: { id: securityAccountId }
        });

        if (!account) {
            throw new NotFoundException("Security account not found");
        }

        permission.startTime = time;
        permission.exitSecurityAccount = account;

        return this.permissionRepository.save(permission);
    }

    // Enregistrement de l'heure réelle de retour
    async recordReturn(
        permissionId: string,
        securityAccountId: string,
        time: string
    ) {

        const permission = await this.permissionRepository.findOne({
            where: { id: permissionId }
        });

        if (!permission) {
            throw new NotFoundException("Permission not found");
        }

        if (permission.status !== LeaveStatus.APPROVED) {
            throw new ForbiddenException("This permission is not approved");
        }

        if (!permission.startTime) {
            throw new BadRequestException(
                "The employee's exit time must be recorded first"
            );
        }

        const account = await this.securityAccountRepository.findOne({
            where: { id: securityAccountId }
        });

        if (!account) {
            throw new NotFoundException("Security account not found");
        }

        permission.endTime = time;
        permission.returnSecurityAccount = account;

        return this.permissionRepository.save(permission);
    }

    async remove(id: string) {
        const permission = await this.permissionRepository.findOne({
            where: { id },
        });

        if (!permission) {
            throw new NotFoundException(
                `Permission 2h with ID ${id} not found`
            );
        }

        await this.permissionRepository.remove(permission);

        return {
            message: "Permission 2h deleted successfully",
            id,
        };
    }
}
