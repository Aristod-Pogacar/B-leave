import { Injectable } from '@nestjs/common';
import { Permission2h } from './entities/permission2h.entity';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Like, Repository } from 'typeorm';
import { CreatePermission2hDto } from './dto/create-permission2h.dto';
import { UpdatePermission2hDto } from './dto/update-permission2h.dto';
import { Employee } from '../employee/entities/employee.entity';
import { Between } from 'typeorm';
import { Response } from 'express';

import * as nodemailer from 'nodemailer';
import { UserService } from '../user/user.service';
import { ConfigService } from '@nestjs/config';
import { Site, User, UserRole } from '../user/entities/user.entity';
import { LeaveStatus } from '../leave/entities/leave.entity';
import { MailerService } from '@nestjs-modules/mailer';
import { HistoryService } from '../history/history.service';
import { HistoryReason } from '../history/entities/history.entity';
import { EmployeeService } from 'src/employee/employee.service';

const ExcelJS = require('exceljs');

@Injectable()
export class Permission2hService {

  constructor(
    private readonly userService: UserService,
    @InjectRepository(Permission2h)
    private permission2hRepository: Repository<Permission2h>,
    // @InjectRepository(Payroll)
    // private payrollRepository: Repository<Payroll>,
    private readonly configService: ConfigService,
    private readonly mailerService: MailerService,
    private readonly historyService: HistoryService,
    private readonly employeeService: EmployeeService,
  ) {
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

  // async sendEmail(employee: Employee) {
  //   return await envoyerEmail(employee);
  // }
  async rejectLeave(permissionId: string, userId: string) {
    const permission = await this.permission2hRepository.findOne({ where: { id: permissionId } });
    if (!permission) {
      throw new Error('Permission not found');
    }
    const user = await this.userService.findOne(userId);
    if (!user) {
      throw new Error('User not found');
    }
    permission.status = LeaveStatus.REJECTED;
    permission.approver = user;
    permission.approved_date = new Date();
    return this.permission2hRepository.save(permission);
  }

  async approveLeave(permissionId: string, userId: string) {
    const date = new Date();
    const permission = await this.permission2hRepository.findOne({ where: { id: permissionId } });
    if (!permission) {
      throw new Error('Permission not found');
    }
    const user = await this.userService.findOne(userId);
    if (!user) {
      throw new Error('User not found');
    }
    if (permission.hr_approuved == false) {
      if (user.role == UserRole.MANAGER) {
        if (permission.manager_approuved == false) {
          permission.manager_approuved = true
          permission.approved_date = date
          permission.status = LeaveStatus.APPROVED_BY_MANAGER;
          permission.approver = user;
        }
      } else if (user.role == UserRole.ADMIN || user.role == UserRole.HR_LEAD || user.role == UserRole.PAYROLL) {
        if (permission.manager_approuved == true) {
          permission.hr_approuved = true
          permission.hr_approved_date = date
          permission.status = LeaveStatus.APPROVED;
          permission.hr_approver = user;
        }
      }
    }
    return this.permission2hRepository.save(permission);
  }

  async getNonApprouvedLeaves(id: any, status: any = [LeaveStatus.APPROVED_BY_MANAGER, LeaveStatus.PENDING]) {
    let permission: Permission2h[] = []
    const user = await this.userService.findOne(id);
    if (!user) return []
    if (user.role == UserRole.MANAGER) {
      // permission = await this.permission2hRepository.find({ where: { employee: { manager: { id } } }, relations: ['employee'], order: { date: 'ASC' } });
      permission = await this.permission2hRepository.find({
        where: {
          employee: [{
            manager: {
              matricule: user.employee?.matricule
            }
          }, {
            manager: {
              manager: {
                matricule: user.employee?.matricule
              }
            }
          }],
          status: LeaveStatus.PENDING
        },
        relations: ['employee'],
        order: { date: 'ASC' }
      });
      // permission = await this.permission2hRepository.find({ where: { employee: { manager: { id } }, status: LeaveStatus.PENDING }, relations: ['employee'], order: { date: 'ASC' } });
    } else {
      console.log("SITE:", this.getAllowedSites(user.site))
      // permission = await this.permission2hRepository.find({ where: { employee: { site: In([Site.ABE1, Site.ABE2]) }, status: In([LeaveStatus.APPROVED_BY_MANAGER, LeaveStatus.PENDING]) }, relations: ['employee'], order: { date: 'ASC' } });
      permission = await this.permission2hRepository.find({
        where: {
          employee: {
            site: In(this.getAllowedSites(user.site))
          },
          status: In(status)
        },
        order: {
          date: 'ASC'
        },
        relations: ['employee']
      });
      // permission = await this.permission2hRepository.find({ where: { status: In[LeaveStatus.APPROVED_BY_MANAGER, LeaveStatus.PENDING] }, relations: ['employee'], order: { date: 'ASC' } });
    }
    return permission;
  }

  async paginatePermission2h(
    search: string,
    page: number,
    limit: number,
    startDate: string,
    endDate: string,
    site: string,
    user: any,
  ) {
    const skip = (page - 1) * limit;

    const query = this.permission2hRepository
      .createQueryBuilder('p')
      .leftJoinAndSelect('p.employee', 'employee')
      .leftJoinAndSelect('p.exitSecurityAccount', 'exitSecurityAccount')
      .leftJoinAndSelect('p.returnSecurityAccount', 'returnSecurityAccount');

    if (user.role === UserRole.MANAGER) {
      query.andWhere('employee.manager = :manager', { manager: user.employee.id });
    }

    if (search) {
      query.andWhere(
        `(
        employee.matricule LIKE :search
        OR employee.name LIKE :search
        OR employee.firstname LIKE :search
        OR p.id LIKE :search
        OR p.reason LIKE :search
        OR p.expectedStartTime LIKE :search
        OR p.expectedEndTime LIKE :search
        OR CAST(p.date AS DATE) LIKE :search
      )`,
        { search: `%${search}%` },
      );
    }

    if (site && site !== 'all') {
      query.andWhere('employee.site = :site', { site });
    }

    if (startDate) {
      query.andWhere('CAST(p.date AS DATE) >= :startDate', { startDate });
    }

    if (endDate) {
      query.andWhere('CAST(p.date AS DATE) <= :endDate', { endDate });
    }

    const [data, total] = await query
      .orderBy('p.date', 'DESC')
      .addOrderBy('p.id', 'ASC')
      .offset(skip)
      .limit(limit)
      .getManyAndCount();

    return {
      data,
      total,
      totalPages: Math.ceil(total / limit),
      currentPage: page,
    };
  }

  async getToExport(
    search: string,
    startDate: string,
    endDate: string,
    site: string,
    user: any,
  ) {

    const query = this.permission2hRepository
      .createQueryBuilder('p')
      .leftJoinAndSelect('p.employee', 'employee');

    if (user.role === UserRole.MANAGER) {
      query.andWhere('employee.manager = :manager', { manager: user.id });
    }

    if (search) {
      query.andWhere(
        `(
        employee.matricule LIKE :search
        OR employee.name LIKE :search
        OR employee.firstname LIKE :search
        OR p.id LIKE :search
        OR p.reason LIKE :search
        OR p.expectedStartTime LIKE :search
        OR p.expectedEndTime LIKE :search
        OR CAST(p.date AS DATE) LIKE :search
      )`,
        { search: `%${search}%` },
      );
    }

    if (site && site !== 'all') {
      query.andWhere('employee.site = :site', { site });
    }

    if (startDate) {
      query.andWhere('CAST(p.date AS DATE) >= :startDate', { startDate });
    }

    if (endDate) {
      query.andWhere('CAST(p.date AS DATE) <= :endDate', { endDate });
    }

    const [data, total] = await query
      .orderBy('p.date', 'DESC')
      .getManyAndCount();

    return { data, total };
  }

  async paginatePermission2hById(
    id: number,
    search: string,
    page: number,
    limit: number,
    date: string,
  ) {
    const skip = (page - 1) * limit;
    const query = this.permission2hRepository
      .createQueryBuilder('p')
      .leftJoinAndSelect('p.employee', 'employee')
      .where('p.id = :id', { id });

    // // ✅ Recherche multi-champs sécurisée
    // if (search) {
    //   query.where(
    //     `
    //     p.id = :id
    //     `,
    //     { id: `%${id}%` },
    //   );
    // }

    if (date) {
      query.where('CAST(p.date AS DATE) = :date', { date });
    }

    const [data, total] = await query
      .orderBy('p.date', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    return {
      data,
      total,
      totalPages: Math.ceil(total / limit),
      currentPage: page,
    };
  }

  async create(dto: CreatePermission2hDto) {
    console.log("PERMISSION 2h:", dto);

    const employee = await this.employeeService.findOneByMatricule(dto.employee);

    if (!employee) {
      throw new Error(`Employee with matricule ${dto.employee} not found`);
    }

    // 2. Construire l'entité complète
    const entity = this.permission2hRepository.create({
      ...dto,
      employee,  // Remplacement du string par l'objet Employee
    });

    // 3. Enregistrer
    const permission = await this.permission2hRepository.save(entity);
    await this.historyService.create({
      reason: HistoryReason.PERMISSION_2H,
      message: "Permission 2h " + permission.date + " of " + permission.employee.name + " " + permission.employee.firstname + " requested by QUIOSQUE",
      created_by: dto.employee,
    });

    var email: string[] = [];
    const manager = employee.manager;
    var managerUser: User | null = null;
    if (manager) {
      managerUser = await this.userService.findOneByMatricule(manager.matricule);
      if (managerUser && managerUser.email !== undefined && managerUser.email !== null && managerUser.email !== "" && managerUser.email !== "undefined") email.push(managerUser.email);
    }

    const emailAdress = this.configService.get<string>('EMAIL_ADRESS')
    const emailPassword = this.configService.get<string>('EMAIL_PASSWORD')
    if (email.length > 0) {
      if (emailAdress && emailPassword) {
        //     await this.mailerService.sendMail({
        //       to: email,
        //       subject: 'Permission 2h',
        //       text: 'Permission 2h',
        //       html: `
        //   <div style="font-family: Arial, sans-serif; font-size: 14px; color: #333; line-height: 1.6;">
        //     <p>
        //       Bonjour Monsieur/Madame,
        //     </p>
        //     <p>
        //       Nous souhaitons vous informer que l'employé(e) avec la matricule <strong>${employee.matricule} (${employee.name} ${employee.firstname})</strong> a pris une permission de deux heures.
        //     </p>
        //     <p>
        //       <strong>
        //         Raison: ${permission.reason}<br>
        //         Heure de départ: ${permission.expectedStartTime}<br>
        //         Heure d'arrivé: ${permission.expectedEndTime}<br>
        //       </strong>
        //     </p>
        //     <p>
        //       Cordialement,<br>
        //       L'équipe RH
        //     </p>
        //     <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;">
        //     <p>
        //       Hello Mister/Misses,
        //     </p>
        //     <p>
        //       We would like to inform you that the employee with matricule <strong>${employee.matricule} (${employee.name} ${employee.firstname})</strong> has taken a two-hour leave.
        //     </p>
        //     <p>
        //       <strong>
        //         Reason: ${permission.reason}<br>
        //         Start time: ${permission.expectedStartTime}<br>
        //         End time: ${permission.expectedEndTime}<br>
        //       </strong>
        //     </p>
        //     <p>
        //       Best regards,<br>
        //       HR Team
        //     </p>
        //   </div>
        // `
        //     });
      }
    }
    return permission;
  }

  findAll() {
    return this.permission2hRepository.find();
  }

  async findOne(id: string) {
    const permission = await this.permission2hRepository.findOne({
      where: { id },
      relations: [
        'employee',
        'employee.manager',
        'employee.manager.user'
      ]
    });

    return permission;
  }

  async getPermission2h(date: string, site: string) {
    const start = new Date(date);
    start.setHours(0, 0, 0, 0);

    const end = new Date(date);
    end.setHours(23, 59, 59, 999);

    return this.permission2hRepository
      .createQueryBuilder('p')
      .leftJoinAndSelect('p.employee', 'e')
      .where('p.date BETWEEN :start AND :end', { start, end })
      .andWhere('e.site = :site', { site })
      .getMany();
  }

  async exportPermission2hToExcel(
    data: any[],
    res: Response,
    date: string,
  ) {
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Permission 2h');

    /* ================= TITRE ================= */
    worksheet.mergeCells('A1:H1');
    const titleCell = worksheet.getCell('A1');
    titleCell.value = `PERMISSION 2H - ${date}`;
    titleCell.font = {
      size: 16,
      bold: true,
    };
    titleCell.alignment = { vertical: 'middle', horizontal: 'center' };

    /* ================= EN-TÊTES ================= */
    worksheet.addRow([]);
    const headerRow = worksheet.addRow([
      'Matricule',
      'Full name',
      'Site',
      'Reason',
      'Date',
      'Quitted time',
      'Return time',
    ]);

    headerRow.eachCell((cell) => {
      cell.font = { bold: true };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFEEEEEE' },
      };
      cell.border = {
        top: { style: 'thin' },
        left: { style: 'thin' },
        bottom: { style: 'thin' },
        right: { style: 'thin' },
      };
    });

    /* ================= DONNÉES ================= */
    data.forEach((p) => {
      worksheet.addRow([
        p.employee.matricule,
        p.employee.name + " " + p.employee.firstname,
        p.employee.site,
        p.reason,
        p.date,
        p.expectedStartTime,
        p.expectedEndTime,
      ]);
    });

    /* ================= LARGEUR DES COLONNES ================= */
    worksheet.columns = [
      { width: 15 },
      { width: 30 },
      { width: 15 },
      { width: 30 },
      { width: 15 },
      { width: 20 },
      { width: 20 },
    ];

    /* ================= FOOTER ================= */
    worksheet.addRow([]);
    worksheet.addRow([`Exported on ${new Date().toLocaleString()}`]);

    /* ================= RÉPONSE HTTP ================= */
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename=permission2h_${date}.xlsx`,
    );

    await workbook.xlsx.write(res);
    res.end();
  }


  async update(id: string, dto: UpdatePermission2hDto) {
    // 1. Vérifier que la permission existe
    const permission = await this.permission2hRepository.findOne({
      where: { id },
    });

    if (!permission) {
      throw new Error(`Permission with id ${id} not found`);
    }

    if (!dto.employee) {
      throw new Error(`Employee with id ${dto.employee} not found`);
    }

    // 2. S'il y a un employee dans le DTO → charger la relation
    let employee = await this.employeeService.findOneByMatricule(dto.employee)

    if (!employee) {
      throw new Error(
        `Employee with matricule '${dto.employee}' not found`
      );

    }

    // 3. Fusionner les valeurs déjà existantes avec les nouvelles
    const updated = this.permission2hRepository.merge(permission, {
      ...dto,
      employee, // relation mise à jour ou conservée
    });

    // 4. Sauvegarder
    return await this.permission2hRepository.save(updated);
  }

  remove(id: string) {
    return this.permission2hRepository.delete(id);
  }

  async countToday(): Promise<number> {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    return await this.permission2hRepository.count({
      where: {
        date: today,
      },
    });
  }

}
