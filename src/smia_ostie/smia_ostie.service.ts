import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Employee } from '../employee/entities/employee.entity';
import { Between, Repository } from 'typeorm';
import { CreateSmiaOstieDto } from './dto/create-smia_ostie.dto';
import { UpdateSmiaOstieDto } from './dto/update-smia_ostie.dto';
import { SmiaOstie } from './entities/smia_ostie.entity';
import { Response } from 'express';
import { Site, UserRole } from '../user/entities/user.entity';
import { MailerService } from '@nestjs-modules/mailer';
import { HistoryReason } from '../history/entities/history.entity';
import { HistoryService } from '../history/history.service';
const ExcelJS = require('exceljs');

@Injectable()
export class SmiaOstieService {
  constructor(
    private readonly config: ConfigService,

    @InjectRepository(SmiaOstie)
    private readonly SmiaOstieRepo: Repository<SmiaOstie>,

    @InjectRepository(Employee)
    private readonly employeeRepo: Repository<Employee>,
    private readonly configService: ConfigService,
    private readonly mailerService: MailerService,
    private readonly historyService: HistoryService,
  ) { }

  async getManagerConsultations(managerId: string) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    return this.SmiaOstieRepo.find({
      where: { employee: { manager: { id: managerId } }, date: today },
      relations: ['employee'],

    });
  }

  private getWeekRange() {
    const now = new Date();

    const day = now.getDay(); // 0 = dimanche
    const diffToMonday = day === 0 ? -6 : 1 - day;

    const monday = new Date(now);
    monday.setDate(now.getDate() + diffToMonday);
    monday.setHours(0, 0, 0, 0);

    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    sunday.setHours(23, 59, 59, 999);

    return { monday, sunday };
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

  async toExport(
    search: string,
    user: any,
    startDate?: string,
    endDate?: string,
  ) {
    const allowedSites = this.getAllowedSites(user.site);
    const query = this.SmiaOstieRepo.createQueryBuilder('ms')
      .leftJoinAndSelect('ms.employee', 'employee')
      .andWhere('employee.site IN (:...sites)', { sites: allowedSites });

    if (search && search.trim() !== '') {
      query.andWhere(
        '(employee.matricule LIKE :s OR employee.fullname LIKE :s)',
        { s: `%${search}%` }
      );
    }

    if (startDate && startDate.trim() !== '') {
      query.andWhere('ms.date >= :startDate', { startDate });
    }

    if (endDate && endDate.trim() !== '') {
      query.andWhere('ms.date <= :endDate', { endDate });
    }

    const data = await query.getMany();

    return data;
  }

  async paginateMedicalService(
    search: string,
    page: number,
    limit: number,
    user: any,
    startDate?: string,
    endDate?: string,
  ) {
    const allowedSites = this.getAllowedSites(user.site);
    const query = this.SmiaOstieRepo.createQueryBuilder('ms')
      .leftJoinAndSelect('ms.employee', 'employee')
    // .andWhere('employee.site IN (:...sites)', { sites: allowedSites });

    console.log("ALLOWED SITES:", allowedSites)

    if (search && search.trim() !== '') {
      query.andWhere(
        '(employee.matricule LIKE :s OR employee.name LIKE :s OR employee.firstname LIKE :s)',
        { s: `%${search}%` }
      );
    }

    if (startDate && startDate.trim() !== '') {
      query.andWhere('ms.date >= :startDate', { startDate });
    }

    if (endDate && endDate.trim() !== '') {
      query.andWhere('ms.date <= :endDate', { endDate });
    }

    const total = await query.getCount();
    const data = await query
      .skip((page - 1) * limit)
      .take(limit)
      .getMany();

    console.log("CONSULTATION:", data)

    return { data, total, totalPages: Math.ceil(total / limit) };
  }

  async countByDayForCurrentWeek(site: string) {
    const { monday, sunday } = this.getWeekRange();

    const raw = await this.SmiaOstieRepo
      .createQueryBuilder('s')
      .leftJoin('s.employee', 'e')
      .select('DAYOFWEEK(s.date_at)', 'day') // 1 = dimanche
      .addSelect('COUNT(*)', 'count')
      .where('s.date_at BETWEEN :monday AND :sunday', { monday, sunday })
      .andWhere('e.site = :site', { site })
      .groupBy('day')
      .getRawMany();

    // Initialiser lundi → dimanche
    const result = [0, 0, 0, 0, 0, 0, 0];

    raw.forEach(r => {
      const mysqlDay = Number(r.day); // 1..7 (dimanche..samedi)
      const index = mysqlDay === 1 ? 6 : mysqlDay - 2;
      result[index] = Number(r.count);
    });

    return result;
  }

  async create(createSmiaOstieDto: CreateSmiaOstieDto) {
    const employee = await this.employeeRepo.findOne({ where: { matricule: createSmiaOstieDto.employee }, relations: ['manager'] });

    if (!employee) {
      return {
        "status": "error",
        "message": "Matricule introuvable"
      };
    }
    const date = createSmiaOstieDto.date
      ? new Date(createSmiaOstieDto.date)
      : new Date();

    date.setHours(0, 0, 0, 0);

    const existingSmiaOstie = await this.SmiaOstieRepo.findOne({
      where: {
        employee: { matricule: createSmiaOstieDto.employee },
        date: date,
      },
    });

    if (existingSmiaOstie) {
      return {
        "status": "error",
        "message": "L'employé est déjà inscrit pour cette date."
      };
    }


    const smia = await this.SmiaOstieRepo.create({
      ...createSmiaOstieDto,
      employee,
    });

    const consultation = await this.SmiaOstieRepo.save(smia);
    await this.historyService.create({
      reason: HistoryReason.CONSULTATION_MEDICAL,
      message: "New consultation " + consultation.reason + " of " + consultation.employee.name + " " + consultation.employee.firstname + " requested by QUIOSQUE",
      created_by: consultation.employee.matricule,
    });

    var email: string[] = [];
    const manager = employee.manager;
    if (manager) email.push(manager.user?.email ?? '');
    const emailAdress = this.configService.get<string>('EMAIL_ADRESS')
    const emailPassword = this.configService.get<string>('EMAIL_PASSWORD')
    if (email.length > 0) {
      if (emailAdress && emailPassword) {
        // await this.mailerService.sendMail({
        //   to: email,
        //   subject: 'Consultation médicale',
        //   text: 'Consultation médicale',
        //   html: `
        //   <div style="font-family: Arial, sans-serif; font-size: 14px; color: #333; line-height: 1.6;">
        //     <p>
        //       Bonjour Monsieur/Madame,
        //     </p>
        //     <p>
        //       Un membre de votre équipe ayant la matricule <strong>${employee.matricule} (${employee.name} ${employee.firstname})</strong> a envoyé une demande de consultation médicale sur <a href="http://localhost:4000/smia-ostie/list" target="_blank">B-Leave</a>.
        //     </p>
        //     <p>
        //       <strong>
        //         Date de consultation: ${consultation.date}<br>
        //         Raison: ${consultation.reason}<br>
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
        //       A member of your team with matricule <strong>${employee.matricule} (${employee.name} ${employee.firstname})</strong> has taken a medical consultation on <a href="http://localhost:4000/smia-ostie/list" target="_blank">B-Leave</a>.
        //     </p>
        //     <p>
        //       <strong>
        //         Consultation date: ${consultation.date}<br>
        //         Reason: ${consultation.reason}<br>
        //       </strong>
        //     </p>
        //     <p>
        //       Best regards,<br>
        //       HR Team
        //     </p>
        //   </div>
        // `
        // });
      }
    }

    return consultation;
  }

  async findAll() {
    return await this.SmiaOstieRepo.find();
  }

  async findOne(id: string) {
    return await this.SmiaOstieRepo.findOne({ relations: ['employee', 'employee.user'], where: { id } });
  }

  async update(id: string, updateSmiaOstieDto: UpdateSmiaOstieDto) {
    let employeeEntity;

    // Si employee (matricule) est envoyé, alors on le remplace par l'entité
    if (updateSmiaOstieDto.employee) {
      employeeEntity = await this.employeeRepo.findOne({
        where: { matricule: updateSmiaOstieDto.employee },
      });

      if (!employeeEntity) {
        throw new NotFoundException("Matricule introuvable");
      }
    }

    // On crée l'objet update
    const updatePayload: any = {
      ...updateSmiaOstieDto,
    };

    // Si employeeEntity existe, on remplace l'employee par l'entité
    if (employeeEntity) {
      updatePayload.employee = employeeEntity;
    }

    return this.SmiaOstieRepo.update(id, updatePayload);
  }

  async remove(id: string) {
    return await this.SmiaOstieRepo.delete(id);
  }

  async findByDateDoingToday() {
    const today = new Date();
    today.setHours(0, 0, 0, 0); // Set to the beginning of today

    const tomorrow = new Date(today);
    tomorrow.setDate(today.getDate() + 1); // Set to the beginning of tomorrow

    return this.SmiaOstieRepo.find({
      where: {
        date: Between(today, tomorrow),
      },
    });
  }

  async paginateToday(page: number, limit: number) {
    const skip = (page - 1) * limit;

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const todayEnd = new Date();
    todayEnd.setHours(23, 59, 59, 999);

    const [data, total] = await this.SmiaOstieRepo.findAndCount({
      where: {
        date_at: Between(todayStart, todayEnd), // ✅ ICI C'EST PROPRE
      },
      relations: ['employee'],
      skip,
      take: limit,
      order: { id: 'DESC' },
    });

    return {
      data,
      total,
      totalPages: Math.ceil(total / limit),
    };
  }

  async paginateHistory(date: string, search: string, page: number, limit: number) {
    const skip = (page - 1) * limit;

    const [data, total] = await this.SmiaOstieRepo
      .createQueryBuilder('m')
      .leftJoinAndSelect('m.employee', 'e')
      .where(
        '(e.matricule LIKE :search OR e.fullname LIKE :search OR e.departement LIKE :search OR m.reason LIKE :search)',
        { search: `%${search}%` },
      )
      .andWhere(date ? 'DATE(m.date_at) = :date' : '1=1', { date })
      .orderBy('m.date_at', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    return {
      data,
      total,
      totalPages: Math.ceil(total / limit),
    };
  }

  async findByDate(date: Date) {
    const startOfDay = new Date(date);
    startOfDay.setHours(0, 0, 0, 0);

    const endOfDay = new Date(date);
    endOfDay.setHours(23, 59, 59, 999);

    return this.SmiaOstieRepo.find({
      where: {
        date: Between(startOfDay, endOfDay),
      },
    });
  }

  async countToday() {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date();
    endOfDay.setHours(23, 59, 59, 999);
    return this.SmiaOstieRepo.count({
      where: {
        date: Between(startOfDay, endOfDay),
      },
    });
  }

  async getSmiaOstie(startDate: string, endDate: string, site: string) {
    const start = new Date(startDate);
    start.setHours(0, 0, 0, 0);

    const end = new Date(endDate);
    end.setHours(23, 59, 59, 999);

    return this.SmiaOstieRepo
      .createQueryBuilder('p')
      .leftJoinAndSelect('p.employee', 'e')
      .where('p.date BETWEEN :start AND :end', { start, end })
      .andWhere('e.site = :site', { site })
      .getMany();
  }

  async exportSmiaOstieToExcel(
    data: any[],
    res: Response,
    startDate: string,
    endDate: string,
  ) {
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('MEDICAL SERVICE');

    /* ================= TITRE ================= */
    worksheet.mergeCells('A1:H1');
    const titleCell = worksheet.getCell('A1');
    titleCell.value = `MEDICAL SERVICE - from ${startDate} to ${endDate}`;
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
      'Status',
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
        p.employee.fullname,
        p.employee.site,
        p.reason,
        p.date,
        p.status,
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
      `attachment; filename=medical_services_${startDate}_to_${endDate}.xlsx`,
    );

    await workbook.xlsx.write(res);
    res.end();
  }

  async getMedicalRateBySectionToday(): Promise<SectionMedicalStat[]> {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const tomorrow = new Date(today);
    tomorrow.setDate(today.getDate() + 1);

    const sections = await this.employeeRepo
      .createQueryBuilder("employee")
      .leftJoin(
        "employee.smia_ostie",
        "smia",
        `
      smia.status = :status
      AND smia.date >= :today
      AND smia.date < :tomorrow
      `,
        {
          status: "approved",
          today,
          tomorrow
        }
      )
      .select("employee.section", "section")
      .addSelect("COUNT(DISTINCT employee.id)", "employees")
      .addSelect("COUNT(DISTINCT smia.employee_matricule)", "consultation")
      .where('employee.is_active = :isActive AND employee.is_deleted = :isDeleted', { isActive: true, isDeleted: false })
      .groupBy("employee.section")
      .getRawMany();

    return sections
      .map(s => ({
        section: s.section,
        employees: Number(s.employees),
        consultation: Number(s.consultation),
        pct: Number(
          (
            (Number(s.consultation) /
              Number(s.employees)) * 100
          ).toFixed(0)
        )
      }))
      .sort((a, b) => b.pct - a.pct);
  }

  async getMedicalConsultationByManager(): Promise<any[]> {

    const today = new Date()
    today.setHours(0, 0, 0, 0)

    const tomorrow = new Date(today)
    tomorrow.setDate(today.getDate() + 1)

    const employees = await this.employeeRepo.find({
      relations: {
        manager: true,
      }
    });

    const consultations = await this.SmiaOstieRepo.find({
      relations: {
        employee: true,
      },
      where: {
        date: Between(today, tomorrow),
      }
    });

    const managerMap = new Map();

    // Initialisation des managers
    employees.forEach(employee => {

      if (!employee.manager) return;

      const managerId = employee.manager.id;

      if (!managerMap.has(managerId)) {

        managerMap.set(managerId, {
          id: managerId,
          manager: employee.manager.name + ' ' + employee.manager.firstname,
          consultation: 0,
          employees: 0,
          employeeIds: [],
        });
      }

      const entry = managerMap.get(managerId);

      entry.employeeIds.push(employee.id);
      entry.employees += 1;
    });

    // Comptage des consultations
    consultations.forEach(consultation => {

      managerMap.forEach(entry => {

        if (
          entry.employeeIds.includes(
            consultation.employee?.id
          )
        ) {
          entry.consultation += 1;
        }

      });

    });

    // Résultat final
    const result = Array.from(managerMap.values()).map(entry => ({

      id: entry.id,
      manager: entry.manager,
      employees: entry.employees,

      consultation: entry.consultation,

      pct:
        entry.employees > 0
          ? Math.round(
            (entry.consultation / entry.employees) * 100
          )
          : 0

    }));

    // Trier du plus élevé au plus faible
    result.sort((a, b) => b.consultation - a.consultation);

    return result;
  }

}

export interface SectionMedicalStat {
  section: string;
  employees: number;
  consultation: number;
  pct: number;
}
