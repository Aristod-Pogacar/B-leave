import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { CreateEmployeeDto } from './dto/create-employee.dto';
import { UpdateEmployeeDto } from './dto/update-employee.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { Employee, EmployeeType, ExternalEmployee } from './entities/employee.entity';
import { Between, FindOptionsOrderValue, In, IsNull, LessThanOrEqual, Like, MoreThanOrEqual, Not, Repository } from 'typeorm';
import * as ExcelJS from 'exceljs';
import * as XLSX from 'xlsx';
import { Leave, LeaveStatus } from '../leave/entities/leave.entity';
import { Site, User, UserRole } from '../user/entities/user.entity';
import * as bcrypt from 'bcrypt';
import { CryptoService } from '../crypto/crypto.service';
import { CompareAdminDto } from './dto/compare-admin.dto';
import { HistoryService } from '../history/history.service';
import { HistoryReason } from '../history/entities/history.entity';
import { EmployeeHistory } from '../employee-history/entities/employee-history.entity';
import { HolidayService } from '../holiday/holiday.service';
import { CarriedForward } from '../carried-forward/entities/carried-forward.entity';
import { DataSource } from 'typeorm';
import { UserService } from '../user/user.service';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';

@Injectable()
export class EmployeeService {
  private readonly logger = new Logger(EmployeeService.name);

  constructor(
    private readonly httpService: HttpService,
    @InjectRepository(Employee)
    private readonly employeeRepository: Repository<Employee>,
    @InjectRepository(EmployeeHistory)
    private readonly employeeHistoryRepository: Repository<EmployeeHistory>,
    @InjectRepository(Leave)
    private readonly leaveRepository: Repository<Leave>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(CarriedForward)
    private readonly carriedForwardRepository: Repository<CarriedForward>,
    private readonly cryptoService: CryptoService,
    private readonly holidayService: HolidayService,
    private readonly historyService: HistoryService,
    // private readonly userService: UserService,
    private readonly dataSource: DataSource
  ) { }

  /**
 * Convertit une date provenant de l'API en Date valide.
 */
  private parseDate(value?: string | null): Date | null {
    if (!value) return null;

    const date = new Date(value);

    if (isNaN(date.getTime())) {
      return null;
    }

    return date;
  }

  /**
   * Transforme les données de l'API en Employee.
   */
  private mapEmployee(data: ExternalEmployee): Partial<Employee> {
    const contract = data.Contract;
    const factory = data.InfoFacotry;
    const personal = data.perssonel;

    var prefix = '';
    var site = Site.ABE1;
    if (factory && factory.site == "tana") { prefix = 'AMAT'; site = Site.TANA; }
    if (factory && factory.site == "abe1") { prefix = 'AMAA'; site = Site.ABE1; }
    if (factory && factory.site == "abe2") { prefix = 'LMAA'; site = Site.ABE2; }

    const matricule = prefix + String(
      factory?.matricule ?? contract?.matricule ?? ''
    ).trim();

    const status = personal?.status?.toLowerCase();

    return {
      matricule,

      departement: factory?.departement || 'N/A',
      section: factory?.ligne || 'N/A',
      line: factory?.ligne || 'N/A',

      gender: personal?.sexe || 'N/A',

      DOE: this.parseDate(factory?.date_debut)!,
      DOR: this.parseDate(factory?.date_fin)
        ?? this.parseDate(personal?.exited_at),

      division: 'N/A',

      name: personal?.nom || 'N/A',
      firstname: personal?.prenom || '',

      job_level: 'N/A',

      employee_type: undefined,

      designation: factory?.fonction || 'N/A',
      site: site,

      type: contract?.type || factory?.type_contrat || 'N/A',
      contract_type: factory?.type_contrat || contract?.type || 'N/A',

      employee_categorie: contract?.categories
        ? String(contract.categories)
        : undefined,

      is_deleted: false,

      // Un employé sorti ne doit plus être considéré actif
      is_active: status !== 'exited',

      // Les champs sensibles et relations seront gérés séparément
    };
  }


  /**
   * Importation des employés depuis l'API externe.
   */
  // async importEmployees() {
  //   const apiUrl = process.env.EMPLOYEE_API_URL;

  //   if (!apiUrl) {
  //     throw new Error('EMPLOYEE_API_URL est manquant dans le fichier .env');
  //   }

  //   this.logger.log('Début de l’importation des employés...');

  //   const response = await firstValueFrom(
  //     this.httpService.get<ExternalEmployee[]>(apiUrl),
  //   );

  //   const externalEmployees = response.data;
  //   console.log("DATA:", response.data)

  //   if (!Array.isArray(externalEmployees)) {
  //     throw new Error('La réponse de l’API doit être un tableau d’employés.');
  //   }

  //   const mappedEmployees = externalEmployees
  //     .map(employee => this.mapEmployee(employee))
  //     .filter(employee => {
  //       if (!employee.matricule || !employee.DOE) {
  //         this.logger.warn(
  //           `Employé ignoré : matricule ou DOE manquant (${employee.matricule})`
  //         );
  //         return false;
  //       }

  //       return true;
  //     });

  //   const matricules = mappedEmployees.map(employee => employee.matricule!);

  //   // Récupération des employés déjà existants
  //   const existingEmployees = await this.employeeRepository.find({
  //     where: {
  //       matricule: In(matricules),
  //     },
  //   });

  //   const existingMap = new Map(
  //     existingEmployees.map(employee => [employee.matricule, employee]),
  //   );

  //   let created = 0;
  //   let updated = 0;

  //   const employeesToSave: Employee[] = [];

  //   for (const data of mappedEmployees) {
  //     const existing = existingMap.get(data.matricule!);

  //     if (existing) {
  //       // Mise à jour sans écraser les champs internes
  //       Object.assign(existing, data);

  //       employeesToSave.push(existing);
  //       updated++;
  //     } else {
  //       const employee = this.employeeRepository.create({
  //         ...data,

  //         // Valeurs initiales des champs internes obligatoires
  //         app_password: '',
  //         onehr_password: '',
  //       });

  //       employeesToSave.push(employee);
  //       created++;
  //     }
  //   }

  //   // Enregistrement par lots de 500
  //   const batchSize = 500;

  //   for (let i = 0; i < employeesToSave.length; i += batchSize) {
  //     const batch = employeesToSave.slice(i, i + batchSize);

  //     await this.employeeRepository.save(batch, {
  //       chunk: batchSize,
  //     });
  //   }

  //   this.logger.log(
  //     `Import terminé : ${created} employés créés, ${updated} mis à jour.`,
  //   );

  //   return {
  //     message: 'Importation terminée avec succès',
  //     totalReceived: externalEmployees.length,
  //     totalProcessed: employeesToSave.length,
  //     created,
  //     updated,
  //   };
  // }
  async importEmployees() {
    this.logger.log('Début de l’importation des employés...');

    const apiUrl = `${process.env.FLASK_API_URL}/api/employee/full-info`;

    if (!apiUrl) {
      throw new Error('EMPLOYEE_API_URL est introuvable.');
    }

    const response = await firstValueFrom(
      this.httpService.get(apiUrl)
    );

    const externalEmployees = response.data;

    if (!Array.isArray(externalEmployees)) {
      throw new Error('La réponse de l’API doit être un tableau d’employés.');
    }

    let created = 0;
    let updated = 0;
    let skipped = 0;

    // Évite de traiter plusieurs fois le même matricule dans la réponse API
    const processedMatricules = new Set<string>();

    for (const data of externalEmployees) {
      const mapped = this.mapEmployee(data);

      if (!mapped.matricule) {
        skipped++;
        continue;
      }

      const matricule = String(mapped.matricule).trim();

      if (processedMatricules.has(matricule)) {
        this.logger.warn(`Matricule dupliqué dans l'API : ${matricule}`);
        skipped++;
        continue;
      }

      processedMatricules.add(matricule);

      const existing = await this.employeeRepository.findOne({
        where: { matricule },
      });

      if (existing) {
        // Préserve les informations internes qui ne viennent pas de l'API
        Object.assign(existing, mapped);
        await this.employeeRepository.save(existing);
        updated++;
      } else {
        const employee = this.employeeRepository.create({
          ...mapped,
          matricule,
          app_password: '',
          onehr_password: '',
        });

        await this.employeeRepository.save(employee);
        created++;
      }
    }

    this.logger.log('Importation terminée.');

    return {
      message: 'Synchronisation terminée.',
      totalReceived: externalEmployees.length,
      totalProcessed: created + updated,
      created,
      updated,
      skipped,
    };
  }

  async archiveEmployee(id: string, dor: any) {
    const employee = await this.employeeRepository.findOne({ where: { id } });
    if (!employee) {
      throw new BadRequestException("Employee not found");
    }
    const date = new Date(dor);
    date.setHours(12, 0, 0, 0);
    await this.employeeHistoryRepository.save({
      employee: employee,
      matricule: employee.matricule,
      name: employee.name,
      firstname: employee.firstname,
      section: employee.section,
      site: employee.site,
      job_level: employee.job_level,
      line: employee.line,
      departement: employee.departement,
      designation: employee.designation,
      DOR: date,
      DOE: employee.DOE,
      division: employee.division,
      type: employee.type,
      // job_post: employee.job_post,
    });
    employee.is_deleted = true;
    employee.is_active = false;
    employee.DOR = date;
    await this.employeeRepository.save(employee);
    return employee;
  }

  async getEmployeeCountBySection() {
    return this.employeeRepository
      .createQueryBuilder('employee')
      .select('employee.section', 'section')
      .addSelect('COUNT(employee.id)', 'count')
      .where('employee.is_deleted = :isDeleted', { isDeleted: false })
      .andWhere('employee.is_active = :isActive', { isActive: true })
      .groupBy('employee.section')
      .orderBy('employee.section', 'ASC')
      .getRawMany();
  }

  async paginateEmployee(search: string, page: number, limit: number, user: any) {
    const query = this.employeeRepository.createQueryBuilder('e');
    query.leftJoinAndSelect('e.manager', 'manager');
    query.orderBy('e.matricule', 'ASC');

    const role = this.getAllowedSites(user.site);

    if (search && search.trim() !== '') {
      query.andWhere(
        'e.matricule LIKE :s OR e.name LIKE :s OR e.firstname LIKE :s',
        { s: `%${search}%` }
      );
    }
    query.andWhere({ site: In(role) });
    query.andWhere({ is_deleted: false, is_active: true });

    const total = await query.getCount();
    const data = await query
      .skip((page - 1) * limit)
      .take(limit)
      .getMany();

    return { data, total, totalPages: Math.ceil(total / limit) };
  }

  async getMyTeam(user: any, search: string) {
    const query = this.employeeRepository.createQueryBuilder('e');
    query.leftJoinAndSelect('e.manager', 'manager');
    query.orderBy('e.matricule', 'ASC');
    query.where({ manager: { id: user.employee?.id }, is_active: true, is_deleted: false });

    if (search && search.trim() !== '') {
      query.andWhere(
        '(e.matricule LIKE :s OR e.name LIKE :s OR e.firstname LIKE :s OR e.section LIKE :s OR e.designation LIKE :s) AND e.is_deleted = :isDeleted AND e.is_active = :isActive',
        { s: `%${search}%`, isDeleted: false, isActive: true }
      );
    }

    const data = await query.getMany();

    return data;
  }

  async updateEmployeeType(data: { matricule: string, employeeType: EmployeeType }) {
    const employee = await this.employeeRepository.findOne({ where: { matricule: data.matricule } });
    if (!employee) return;
    employee.employee_type = data.employeeType;
    await this.employeeRepository.save(employee);
  }

  async updateManager(data: { matricule: any; manager: any; }) {
    const employee = await this.employeeRepository.findOne({ where: { matricule: data.matricule, is_active: true, is_deleted: false } });
    if (employee) {
      const manager = await this.employeeRepository.findOne({ where: { matricule: data.manager, is_active: true, is_deleted: false } });
      if (manager) {
        employee.manager = manager;
        await this.employeeRepository.save(employee);
      }
    }
  }

  async getAssignedEmployees(managerId: string) {
    return this.employeeRepository.find({
      where: { manager: { id: managerId }, is_active: true, is_deleted: false },
      select: ['name', 'firstname', 'matricule', 'id', 'section', 'line']
    });
  }

  async compare(compareAdminDto: CompareAdminDto) {
    const employee = await this.employeeRepository.findOne({ where: { matricule: compareAdminDto.matricule, is_active: true, is_deleted: false } })
    if (!employee) {
      throw new BadRequestException("Employee not found");
    }
    const compare = await bcrypt.compare(compareAdminDto.password, employee.app_password);
    return { "isEmployee": compare }
  }

  async createOrGet(createEmployeeDto: CreateEmployeeDto) {
    const employee = await this.employeeRepository.findOne({
      where: {
        matricule: createEmployeeDto.matricule
      }
    })
    if (employee) return employee
    return await this.employeeRepository.save({
      ...createEmployeeDto,
      app_password: "",
      onehr_password: ""
    });
  }

  async create(createEmployeeDto: CreateEmployeeDto, res: any, req: any) {
    try {
      await this.employeeRepository.save(createEmployeeDto);
      await this.historyService.create({
        reason: HistoryReason.EMPLOYEE,
        message: "New employee " + createEmployeeDto.matricule + " by " + req.session.user.firstName + " " + req.session.user.name,
        created_by: req.session.user.matricule,
      });
      return res.redirect('/');
    } catch (error) {
      return res.redirect('/employee/new-employee?error=' + error.message);
    }
  }

  findAllByLineAndDepartement(line: string | undefined, departement: string | undefined, skip: number, take: number, year: number) {
    return this.employeeRepository.find({ where: { line, departement, is_active: true, is_deleted: false }, skip, take, order: { matricule: 'ASC' } });
  }

  async updatePassword(data: { matricule: any; app_password: any; onehr_password: any; }) {
    console.log("DATA:", data);

    const salt = await bcrypt.genSalt(10);
    const employee = await this.employeeRepository.findOne({ where: { matricule: data.matricule } });
    if (employee) {
      employee.app_password = bcrypt.hashSync(data.app_password, salt);
      employee.onehr_password = this.cryptoService.encrypt(data.onehr_password);
      await this.employeeRepository.save(employee);
    }
  }

  async assignManager(managerId: string, employeeIds: string[]) {
    const manager = await this.userRepository.findOne({
      where: { id: managerId },
    });

    if (!manager) {
      throw new Error('Manager introuvable');
    }

    // ⚡ Bulk update
    await this.employeeRepository.update(
      { id: In(employeeIds) },
      { manager: manager, is_active: true, is_deleted: false },
    );

    return {
      message: `${employeeIds.length} employees assignés`,
    };
  }

  async getNoManager(site: string, search: string = "") {
    if (!site) {
      throw new BadRequestException("Site is required");
    }
    const allowedSites = this.getAllowedSites(site);
    const employees = await this.employeeRepository.find({
      where: [
        { site: In(allowedSites), matricule: Like(`%${search}%`), is_active: true, is_deleted: false },
        { site: In(allowedSites), firstname: Like(`%${search}%`), is_active: true, is_deleted: false },
        { site: In(allowedSites), name: Like(`%${search}%`), is_active: true, is_deleted: false }
      ],
      select: [
        'name',
        'firstname',
        'matricule',
        'id',
        'section',
        'line'
      ]
    });
    return employees;
  }

  private calculateAccruedLeave(year: number): number {
    const today = new Date();

    let total = 0;

    for (let month = 0; month <= today.getMonth(); month++) {
      const daysInMonth = new Date(year, month + 1, 0).getDate();

      if (month === today.getMonth()) {
        total += (2.5 / daysInMonth) * today.getDate();
      } else {
        total += 2.5;
      }
    }

    return parseFloat(total.toFixed(2));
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

  async getEmployeeBalanceAtDate(
    matricule: string,
    atDate: Date,
  ) {
    const emp = await this.employeeRepository.findOne({
      where: {
        matricule,
        is_active: true,
        is_deleted: false,
      },
    });

    if (!emp) {
      return null;
    }

    const year = atDate.getFullYear();

    const carriedForward = await this.carriedForwardRepository
      .createQueryBuilder('cf')
      .leftJoin('cf.employee', 'employee')
      .select('employee.id', 'employeeId')
      .addSelect('cf.days', 'days')
      .addSelect('cf.daysTaken', 'daysTaken')
      .addSelect('cf.date', 'date')
      .where('employee.id = :employeeId', {
        employeeId: emp.id,
      })
      .andWhere('YEAR(cf.date) = :year', {
        year,
      })
      .andWhere('employee.site = :site', {
        site: emp.site,
      })
      .andWhere(qb => {
        const subQuery = qb
          .subQuery()
          .select('MAX(cf2.date)')
          .from(CarriedForward, 'cf2')
          .leftJoin('cf2.employee', 'emp2')
          .where('emp2.id = employee.id')
          .andWhere('YEAR(cf2.date) = :year')
          .getQuery();

        return `cf.date = ${subQuery}`;
      })
      .setParameter('year', year)
      .getRawOne();


    let debut = 0;
    let daysTaken = 0;


    if (carriedForward) {
      debut = Number(carriedForward.days);
      daysTaken = Number(carriedForward.daysTaken || 0);
    }


    let dateFilter = Between(
      new Date(year, 0, 1),
      atDate
    );


    const localLeaves = await this.leaveRepository.find({
      where: {
        employee: {
          id: emp.id,
        },
        leave_type: 'Local_Leave_AMD',
        status: LeaveStatus.APPROVED,
        start_date: dateFilter,
      },
      relations: [
        'employee'
      ],
    });


    const permissionQuery = this.leaveRepository
      .createQueryBuilder('leave')
      .leftJoin('leave.employee', 'employee')
      .where('employee.id = :id', {
        id: emp.id,
      })
      .andWhere('leave.status = :status', {
        status: LeaveStatus.APPROVED,
      })
      .andWhere('leave.leave_type = :type', {
        type: 'Permission_AMD',
      })
      .andWhere('YEAR(leave.start_date) = :year', {
        year,
      })
      .andWhere('leave.start_date <= :date', {
        date: atDate,
      })
      .andWhere('employee.site = :site', {
        site: emp.site,
      });


    if (carriedForward) {
      permissionQuery.andWhere(
        'leave.start_date >= :cfDate',
        {
          cfDate: carriedForward.date,
        }
      );
    }


    const permissions = await permissionQuery.getMany();


    let permissionTaken = 0;
    let localLeaveTaken = 0;


    for (const leave of localLeaves) {

      const holidays =
        await this.getDaysTakenWithHoliday(
          new Date(leave.start_date)
            .toISOString()
            .split('T')[0],

          new Date(leave.end_date)
            .toISOString()
            .split('T')[0],
        );


      localLeaveTaken +=
        this.calculateDaysBetween(
          new Date(leave.start_date),
          new Date(leave.end_date),
        )
        - holidays;
    }


    permissions.forEach(l => {

      permissionTaken += Number(
        this.calculateDaysBetween(
          new Date(l.start_date),
          new Date(l.end_date),
        )
      );

    });



    let cumulSolde: number;


    if (carriedForward) {

      cumulSolde =
        this.calculateSoldeCumulFromDate(
          new Date(carriedForward.date),
          Number(carriedForward.days),
          atDate,
        );

    } else {

      cumulSolde =
        (
          await this.getEmployeeSolde(
            emp.matricule,
            atDate,
          )
        ).solde_cumul;

    }


    const pris =
      Number(localLeaveTaken.toFixed(2))
      + daysTaken;


    const prisPermission =
      Number(permissionTaken.toFixed(2));


    const restant =
      cumulSolde - pris;



    return {
      ...emp,

      solde_cumul:
        Number(cumulSolde.toFixed(2)),

      solde_debut:
        Number(debut),

      solde_pris:
        Number(pris.toFixed(2)),

      solde_pris_permission:
        Number(prisPermission.toFixed(2)),

      solde_restant:
        Number((restant + debut).toFixed(2)),
    };
  }

  async addUserData(employee: any) {
    // const user = await this.userService.findOneByMatricule(employee.matricule)
    const user = await this.userRepository.findOne({
      where: {
        employee: { matricule: employee.matricule }
      }
    })
    console.log("USER:", user)
    var emp = { ...employee, role: null }
    if (user && (user.role == UserRole.MANAGER || user.role == UserRole.PRODUCTION_MANAGER || user.role == UserRole.HR_LEAD || user.role == UserRole.PAYROLL || user.role == UserRole.ADMIN)) emp = { ...employee, role: user.role }
    return emp
  }

  async getEmployeeWithBalances(search: string, atDate: Date = new Date()) {

    let employees: Employee[];
    let total: number;
    let year = new Date(atDate).getFullYear();

    if (search && search.trim() !== "") {
      [employees, total] = await this.employeeRepository.findAndCount({
        where: [
          { matricule: Like(`%${search}%`), is_active: true, is_deleted: false },
          { name: Like(`%${search}%`), is_active: true, is_deleted: false },
          { firstname: Like(`%${search}%`), is_active: true, is_deleted: false },
          { division: Like(`%${search}%`), is_active: true, is_deleted: false },
          { section: Like(`%${search}%`), is_active: true, is_deleted: false },
        ],
        order: { matricule: 'ASC' },
      });
    } else {
      // 1️⃣ Récupérer les employés
      [employees, total] = await this.employeeRepository.findAndCount({
        where: { is_active: true, is_deleted: false },
        order: { matricule: 'ASC' },
      });
    }

    if (employees.length === 0) {
      return { data: [], total };
    }

    const employeeIds = employees.map(e => e.id);

    const carriedForwards = await this.carriedForwardRepository
      .createQueryBuilder('cf')
      .leftJoin('cf.employee', 'employee')
      .select('employee.id', 'employeeId')
      .addSelect('cf.days', 'days')
      .addSelect('cf.daysTaken', 'daysTaken')
      .addSelect('cf.date', 'date')
      .where('employee.id IN (:...employeeIds)', { employeeIds })
      .andWhere('YEAR(cf.date) = :year', { year })
      .andWhere(qb => {
        const subQuery = qb
          .subQuery()
          .select('MAX(cf2.date)')
          .from(CarriedForward, 'cf2')
          .leftJoin('cf2.employee', 'emp2')
          .where('emp2.id = employee.id')
          .andWhere('YEAR(cf2.date) = :year')
          .getQuery();

        return `cf.date = ${subQuery}`;
      })
      .setParameter('year', year)
      .getRawMany();

    const carriedForwardMap = new Map(
      carriedForwards.map(cf => [
        cf.employeeId,
        {
          days: Number(cf.days),
          daysTaken: Number(cf.daysTaken || 0),
          date: new Date(cf.date),
        },
      ]),
    );

    const today = new Date(atDate);

    // takenLeaves.forEach(async l => {
    //   const holidays = await this.getDaysTakenWithHoliday(l.start_date, l.end_date);
    //   const daysTaken = Number(l.daysTaken) - holidays;
    //   takenLeaveMap.set(l.employeeId, Number(daysTaken.toFixed(2)));
    // });

    // takenPermissions.forEach(async l => {
    //   const holidays = await this.getDaysTakenWithHoliday(l.start_date, l.end_date);
    //   const daysTaken = Number(l.daysTaken) - holidays;
    //   takenPermissionMap.set(l.employeeId, Number(daysTaken.toFixed(2)));
    //   // takenPermissionMap.set(l.employeeId, Number(l.daysTaken));
    // });

    let soldeCumul = 0;

    if (year < today.getFullYear()) {
      // année passée → solde plein
      soldeCumul = 2.5 * 12;
    } else if (year > today.getFullYear()) {
      // année future → rien
      soldeCumul = 0;
    } else {
      // année en cours → calcul journalier
      for (let m = 0; m <= today.getMonth(); m++) {
        const daysInMonth = new Date(year, m + 1, 0).getDate();

        if (m === today.getMonth()) {
          soldeCumul += (2.5 / daysInMonth) * today.getDate();
        } else {
          soldeCumul += 2.5;
        }
      }
    }

    const promises = employees.map(async (emp) => {
      const carriedForward = carriedForwardMap.get(emp.id);

      var debut = 0;
      var daysTaken = 0;
      var dateFilter = Between(new Date(year, 0, 1), new Date(year, 11, 31));
      if (carriedForward) {
        debut = carriedForward.days;
        daysTaken = carriedForward.daysTaken;
        // dateFilter = Between(new Date(carriedForward.date), new Date(year, 11, 31));
      }


      const localLeaves = await this.leaveRepository.find({
        where: {
          employee: { id: emp.id },
          leave_type: 'Local_Leave_AMD',
          status: LeaveStatus.APPROVED,
          start_date: dateFilter,
          // end_date: Between(new Date(year, 0, 1), new Date(year, 11, 31))
        },
        relations: ['employee']
      });
      const permissionQuery = this.leaveRepository
        .createQueryBuilder('leave')
        .leftJoin('leave.employee', 'employee')
        .where('employee.id = :id', { id: emp.id })
        .andWhere('leave.status = :status', { status: LeaveStatus.APPROVED })
        .andWhere('leave.leave_type = :type', { type: 'Permission_AMD' })
        .andWhere('YEAR(leave.start_date) = :year', { year })

      if (carriedForward) {
        permissionQuery.andWhere('leave.start_date >= :cfDate', {
          cfDate: carriedForward.date,
        });
      }

      const permissions = await permissionQuery.getMany();
      // if (permissions.length > 0) console.log('permissions', permissions);
      // if (localLeaves.length > 0) console.log('localLeaves', localLeaves);
      var permissionTaken = 0;
      let localLeaveTaken = 0;

      for (const leave of localLeaves) {
        const holidays = await this.getDaysTakenWithHoliday(
          new Date(leave.start_date).toISOString().split('T')[0],
          new Date(leave.end_date).toISOString().split('T')[0],
        );

        localLeaveTaken +=
          this.calculateDaysBetween(new Date(leave.start_date), new Date(leave.end_date))
          - holidays;
      }
      permissions.forEach(l => {
        permissionTaken += Number(this.calculateDaysBetween(new Date(l.start_date), new Date(l.end_date)));
      });
      // console.log('EMP:', emp.matricule, 'localLeaveTaken', localLeaveTaken);
      // console.log('EMP:', emp.matricule, 'permissionTaken', permissionTaken);

      let cumulSolde: number;

      if (carriedForward) {
        // console.log('CARRIED FORWARD:', carriedForward)

        cumulSolde = this.calculateSoldeCumulFromDate(
          carriedForward.date,
          carriedForward.days,
          today,
        );

      } else {

        cumulSolde =
          (await this.getEmployeeSolde(emp.matricule, today))
            .solde_cumul;

      }
      // const takenLeaveMap = new Map<string, number>();
      // const takenPermissionMap = new Map<string, number>();
      cumulSolde =
        (await this.getEmployeeSolde(emp.matricule, today))
          .solde_cumul;

      const pris = Number(localLeaveTaken.toFixed(2)) + daysTaken;
      const prisPermission = Number(permissionTaken.toFixed(2));
      const restant = cumulSolde - pris;

      const doeDate = new Date(emp.DOE);


      let soldeDebut = 0;
      if (year > doeDate.getFullYear() + 1) {
        var dateDebutCompte = new Date(doeDate.getFullYear() + 1, doeDate.getMonth(), doeDate.getDate());
        if (year - doeDate.getFullYear() > 3) dateDebutCompte = new Date(year - 3, 0, 1);
        for (let i = dateDebutCompte.getFullYear(); i <= year; i += 3) {
          // if (year - i < 3) {
          for (let y = i; y < year; y++) {
            soldeDebut += (await this.getEmployeeSolde(emp.matricule, new Date(y, 11, 31))).solde_restant;
          }
          // }
        }
      }

      return {
        ...emp,
        solde_cumul: Number(cumulSolde.toFixed(2)),
        solde_debut: Number(debut),
        solde_pris: Number(pris.toFixed(2)),
        solde_pris_permission: Number(prisPermission.toFixed(2)),
        solde_restant: Number((restant + debut).toFixed(2)),
      };
    });

    // 2. Attends que TOUTES les promesses soient résolues
    const results = await Promise.all(promises);

    return { data: results, total };
  }

  async getEmployeesWithBalances(
    line: string, departement: string, section: string, division: string, site: string, skip: number, take: number, year: number, user: any, search: string = '') {

    let employees: Employee[];
    let total: number;

    if (user.role === UserRole.MANAGER) {
      if (search && search.trim() !== "") {
        [employees, total] = await this.employeeRepository.findAndCount({
          where: [
            { manager: { id: user.employee?.id }, matricule: Like(`%${search}%`), is_active: true, is_deleted: false },
            { manager: { id: user.employee?.id }, name: Like(`%${search}%`), is_active: true, is_deleted: false },
            { manager: { id: user.employee?.id }, firstname: Like(`%${search}%`), is_active: true, is_deleted: false },
            { manager: { id: user.employee?.id }, division: Like(`%${search}%`), is_active: true, is_deleted: false },
            { manager: { id: user.employee?.id }, section: Like(`%${search}%`), is_active: true, is_deleted: false },
          ],
          order: { matricule: 'ASC' },
          skip,
          take,
        });
      } else {
        [employees, total] = await this.employeeRepository.findAndCount({
          where: { manager: { id: user.employee?.id }, is_active: true, is_deleted: false },
          order: { matricule: 'ASC' },
          skip,
          take,
        });

      }
    } else {
      if (search && search.trim() !== "") {
        [employees, total] = await this.employeeRepository.findAndCount({
          where: [
            { matricule: Like(`%${search}%`), is_active: true, is_deleted: false },
            { name: Like(`%${search}%`), is_active: true, is_deleted: false },
            { firstname: Like(`%${search}%`), is_active: true, is_deleted: false },
            { division: Like(`%${search}%`), is_active: true, is_deleted: false },
            { section: Like(`%${search}%`), is_active: true, is_deleted: false },
          ],
          order: { matricule: 'ASC' },
          skip,
          take,
        });
      } else {
        // 1️⃣ Récupérer les employés
        [employees, total] = await this.employeeRepository.findAndCount({
          // where: { line, section, division, site, is_active: true, is_deleted: false },
          where: { line, section, division, site, is_active: true, is_deleted: false },
          order: { matricule: 'ASC' },
          skip,
          take,
        });
      }
    }

    if (employees.length === 0) {
      return { data: [], total };
    }

    const employeeIds = employees.map(e => e.id);

    const startOfYear = new Date(year, 0, 1);
    const startOfNextYear = new Date(year + 1, 0, 1);

    const carriedForwards = await this.carriedForwardRepository
      .createQueryBuilder('cf')
      .leftJoin('cf.employee', 'employee')
      .select('employee.id', 'employeeId')
      .addSelect('cf.days', 'days')
      .addSelect('cf.daysTaken', 'daysTaken')
      .addSelect('cf.date', 'date')
      .where('employee.id IN (:...employeeIds)', { employeeIds })
      .andWhere('cf.date >= :startOfYear', { startOfYear })
      .andWhere('cf.date < :startOfNextYear', { startOfNextYear })
      .andWhere('employee.site = :site', { site })
      .andWhere(qb => {
        const subQuery = qb
          .subQuery()
          .select('MAX(cf2.date)')
          .from(CarriedForward, 'cf2')
          .leftJoin('cf2.employee', 'emp2')
          .where('emp2.id = employee.id')
          .andWhere('cf2.date >= :startOfYear', { startOfYear })
          .andWhere('cf2.date < :startOfNextYear', { startOfNextYear })
          .getQuery();

        return `cf.date = ${subQuery}`;
      })
      .setParameters({
        startOfYear,
        startOfNextYear,
      })
      .getRawMany();

    const carriedForwardMap = new Map(
      carriedForwards.map(cf => [
        cf.employeeId,
        {
          days: Number(cf.days),
          daysTaken: Number(cf.daysTaken || 0),
          date: new Date(cf.date),
        },
      ]),
    );

    const today = new Date();

    // takenLeaves.forEach(async l => {
    //   const holidays = await this.getDaysTakenWithHoliday(l.start_date, l.end_date);
    //   const daysTaken = Number(l.daysTaken) - holidays;
    //   takenLeaveMap.set(l.employeeId, Number(daysTaken.toFixed(2)));
    // });

    // takenPermissions.forEach(async l => {
    //   const holidays = await this.getDaysTakenWithHoliday(l.start_date, l.end_date);
    //   const daysTaken = Number(l.daysTaken) - holidays;
    //   takenPermissionMap.set(l.employeeId, Number(daysTaken.toFixed(2)));
    //   // takenPermissionMap.set(l.employeeId, Number(l.daysTaken));
    // });

    let soldeCumul = 0;

    if (year < today.getFullYear()) {
      // année passée → solde plein
      soldeCumul = 2.5 * 12;
    } else if (year > today.getFullYear()) {
      // année future → rien
      soldeCumul = 0;
    } else {
      // année en cours → calcul journalier
      for (let m = 0; m <= today.getMonth(); m++) {
        const daysInMonth = new Date(year, m + 1, 0).getDate();

        if (m === today.getMonth()) {
          soldeCumul += (2.5 / daysInMonth) * today.getDate();
        } else {
          soldeCumul += 2.5;
        }
      }
    }

    const promises = employees.map(async (emp) => {
      const carriedForward = carriedForwardMap.get(emp.id);

      var debut = 0;
      var daysTaken = 0;
      var dateFilter = Between(new Date(year, 0, 1), new Date(year, 11, 31));
      if (carriedForward) {
        debut = carriedForward.days;
        daysTaken = carriedForward.daysTaken;
        // dateFilter = Between(new Date(carriedForward.date), new Date(year, 11, 31));
      }


      const localLeaves = await this.leaveRepository.find({
        where: {
          employee: { id: emp.id },
          leave_type: 'Local_Leave_AMD',
          status: LeaveStatus.APPROVED,
          start_date: dateFilter,
          // end_date: Between(new Date(year, 0, 1), new Date(year, 11, 31))
        },
        relations: ['employee']
      });
      const startOfYear = new Date(year, 0, 1);
      const startOfNextYear = new Date(year + 1, 0, 1);

      const permissionQuery = this.leaveRepository
        .createQueryBuilder('leave')
        .leftJoin('leave.employee', 'employee')
        .where('employee.id = :id', { id: emp.id })
        .andWhere('leave.status = :status', {
          status: LeaveStatus.APPROVED,
        })
        .andWhere('leave.leave_type = :type', {
          type: 'Permission_AMD',
        })
        .andWhere('leave.start_date >= :startOfYear', {
          startOfYear,
        })
        .andWhere('leave.start_date < :startOfNextYear', {
          startOfNextYear,
        })
        .andWhere('employee.site = :site', { site });

      if (carriedForward) {
        permissionQuery.andWhere('leave.start_date >= :cfDate', {
          cfDate: carriedForward.date,
        });
      }

      const permissions = await permissionQuery.getMany();
      // if (permissions.length > 0) console.log('permissions', permissions);
      // if (localLeaves.length > 0) console.log('localLeaves', localLeaves);
      var permissionTaken = 0;
      let localLeaveTaken = 0;

      for (const leave of localLeaves) {
        const holidays = await this.getDaysTakenWithHoliday(
          new Date(leave.start_date).toISOString().split('T')[0],
          new Date(leave.end_date).toISOString().split('T')[0],
        );

        localLeaveTaken +=
          this.calculateDaysBetween(new Date(leave.start_date), new Date(leave.end_date))
          - holidays;
      }
      permissions.forEach(l => {
        permissionTaken += Number(this.calculateDaysBetween(new Date(l.start_date), new Date(l.end_date)));
      });
      // console.log('EMP:', emp.matricule, 'localLeaveTaken', localLeaveTaken);
      // console.log('EMP:', emp.matricule, 'permissionTaken', permissionTaken);

      let cumulSolde: number;

      if (carriedForward) {
        // console.log('CARRIED FORWARD:', carriedForward)

        cumulSolde = this.calculateSoldeCumulFromDate(
          carriedForward.date,
          carriedForward.days,
          today,
        );

      } else {

        cumulSolde =
          (await this.getEmployeeSolde(emp.matricule, today))
            .solde_cumul;

      }
      // const takenLeaveMap = new Map<string, number>();
      // const takenPermissionMap = new Map<string, number>();
      cumulSolde =
        (await this.getEmployeeSolde(emp.matricule, today))
          .solde_cumul;

      const pris = Number(localLeaveTaken.toFixed(2)) + daysTaken;
      const prisPermission = Number(permissionTaken.toFixed(2));
      const restant = cumulSolde - pris;

      const doeDate = new Date(emp.DOE);


      let soldeDebut = 0;
      if (year > doeDate.getFullYear() + 1) {
        var dateDebutCompte = new Date(doeDate.getFullYear() + 1, doeDate.getMonth(), doeDate.getDate());
        if (year - doeDate.getFullYear() > 3) dateDebutCompte = new Date(year - 3, 0, 1);
        for (let i = dateDebutCompte.getFullYear(); i <= year; i += 3) {
          // if (year - i < 3) {
          for (let y = i; y < year; y++) {
            soldeDebut += (await this.getEmployeeSolde(emp.matricule, new Date(y, 11, 31))).solde_restant;
          }
          // }
        }
      }

      return {
        ...emp,
        solde_cumul: Number(cumulSolde.toFixed(2)),
        solde_debut: Number(debut),
        solde_pris: Number(pris.toFixed(2)),
        solde_pris_permission: Number(prisPermission.toFixed(2)),
        solde_restant: Number((restant + debut).toFixed(2)),
      };
    });

    // 2. Attends que TOUTES les promesses soient résolues
    const results = await Promise.all(promises);

    return { data: results, total };
  }

  async getEmployees(
    line: string,
    departement: string,
  ) {
    const [employees, total] = await this.employeeRepository.findAndCount({
      where: { line, departement, is_active: true, is_deleted: false },
      order: { matricule: 'ASC' },
    });

    if (employees.length === 0) {
      return { data: [], total };
    } else {
      return { data: employees, total };
    }
  }

  async findDepartement() {
    const results = await this.employeeRepository
      .createQueryBuilder('empoyee')
      .select('DISTINCT empoyee.departement', 'departement')
      .where('empoyee.is_active = :isActive AND empoyee.is_deleted = :isDeleted', { isActive: true, isDeleted: false })
      .getRawMany();

    // this.employeeRepository.find({
    //   select: ['departement'],
    //   where: {}
    // })

    return results.map(res => res.value);
  }

  async findAllDivisions(): Promise<string[]> {
    const results = await this.employeeRepository
      .createQueryBuilder('employee')
      .select('DISTINCT employee.division', 'division')
      .where('employee.is_active = :isActive AND employee.is_deleted = :isDeleted', { isActive: true, isDeleted: false })
      .orderBy('employee.division', 'ASC')
      .getRawMany();

    return results.map((res) => res.division);
  }

  async findAllSections(): Promise<string[]> {
    const results = await this.employeeRepository
      .createQueryBuilder('employee')
      .select('DISTINCT employee.section', 'section')
      .where('employee.is_active = :isActive AND employee.is_deleted = :isDeleted', { isActive: true, isDeleted: false })
      .orderBy('employee.section', 'ASC')
      .getRawMany();

    return results.map((res) => res.section);
  }

  async findAllSectionsWithCount() {
    return await this.employeeRepository
      .createQueryBuilder('employee')
      .select('employee.section', 'section')
      .addSelect('COUNT(employee.id)', 'totalEmployees')
      .where('employee.is_active = :isActive AND employee.is_deleted = :isDeleted', { isActive: true, isDeleted: false })
      .groupBy('employee.section')
      .orderBy('employee.section', 'ASC')
      .getRawMany();
  }

  async findAllConsultationBySection(date: Date) {
    const today = new Date(date);
    today.setHours(0, 0, 0, 0);

    const tomorrow = new Date(today);
    tomorrow.setDate(today.getDate() + 1);

    return await this.employeeRepository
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
  }

  async findAllDepartments(): Promise<string[]> {
    const results = await this.employeeRepository
      .createQueryBuilder('employee')
      .select('DISTINCT employee.departement', 'departement')
      .where('employee.departement IS NOT NULL')
      .andWhere('employee.is_active = :isActive AND employee.is_deleted = :isDeleted', { isActive: true, isDeleted: false })
      .orderBy('employee.departement', 'ASC')
      .getRawMany();

    return results.map((res) => res.departement);
  }

  async findAllLines(): Promise<string[]> {
    const results = await this.employeeRepository
      .createQueryBuilder('employee')
      .select('DISTINCT employee.line', 'line')
      .where('employee.line IS NOT NULL')
      .andWhere('employee.is_active = :isActive AND employee.is_deleted = :isDeleted', { isActive: true, isDeleted: false })
      .orderBy('employee.line', 'ASC')
      .getRawMany();

    return results.map((res) => res.line);
  }

  async find(employeeId: string, select: string[]) {
    return await this.employeeRepository
      .createQueryBuilder('e')
      .where(
        'e.id = :id AND e.is_active = :isActive AND e.is_deleted = :isDeleted',
        { id: employeeId, isActive: true, isDeleted: false },
      )
      // .andWhere('u.id IS NULL')
      .select(select)
      .take(10)
      .getManyAndCount();
  }

  findAll() {
    return this.employeeRepository.find({ order: { matricule: 'ASC' }, relations: { manager: true } });
  }

  findOne(id: string) {
    return this.employeeRepository.findOne({ where: { id }, relations: ['manager', 'user'] });
  }

  update(id: string, updateEmployeeDto: UpdateEmployeeDto) {
    return this.employeeRepository.update(id, updateEmployeeDto);
  }

  async updateEmployee(id: string, updateEmployeeDto: UpdateEmployeeDto, res: any, managerId: string) {
    delete updateEmployeeDto.managerId;
    try {
      const employee = await this.employeeRepository.findOne({ where: { id } });
      if (!employee) {
        return res.status(404).redirect('/employee/edit/' + id + '?error=Employee not found');
      }
      const manager = await this.userRepository.findOne({ where: { employee: { id: managerId } } });
      if (!manager && managerId !== '') return res.status(404).redirect('/employee/edit/' + id + '?error=Manager not found');
      if (managerId === '' || manager == null) {
        await this.employeeRepository.update(id, { ...updateEmployeeDto });
      } else {
        const m = await this.employeeRepository.findOne({ where: { id: managerId } });
        await this.employeeRepository.update(id, { ...updateEmployeeDto, manager: m });
      }
      return res.redirect('/employee/details/' + id);
    } catch (error) {
      console.log(error)
      return res.status(500).redirect('/employee/edit/' + id + '?error=' + error.message);
    }
    // return res.status(200).redirect('/employee/list?message=Employee updated successfully');
  }

  remove(id: string) {
    return this.employeeRepository.delete(id);
  }

  async processExcelBuffer(file: Express.Multer.File) {
    const salt = bcrypt.genSaltSync(10);
    const workbook = new ExcelJS.Workbook();
    if (file.originalname.endsWith('.xls')) {
      const workbook = XLSX.read(file.buffer, { type: 'buffer', cellDates: true });
      const worksheet = workbook.Sheets[workbook.SheetNames[0]];

      const rows: any[] = XLSX.utils.sheet_to_json(worksheet);
      const filtered = rows.map(row => ({
        type: row['Type'],
        employee_categorie: row['Category'],
        departement: row['Dept'],
        section: row['Sect'],
        line: row['Line'],
        matricule: row['Emp Id'],
        gender: row['Gender'],
        DOE: row['D.O.E'],
        division: row['Division'],
        name: row['Name'],
        firstname: row['Firstname'],
        job_level: row['Job Level'],
        designation: row['Designation'],
        site: row['Sit'],
        employee_type: row['Employee Type'] as EmployeeType,
        app_password: bcrypt.hashSync("" + row['App password'], salt),
        onehr_password: this.cryptoService.encrypt(String(row['Onehr password'])),
      }));

      const cleanData = filtered.filter(x => x.matricule);

      const BATCH_SIZE = 100;

      for (let i = 0; i < cleanData.length; i += BATCH_SIZE) {
        const batch = cleanData.slice(i, i + BATCH_SIZE);

        await this.employeeRepository
          .createQueryBuilder()
          .insert()
          .into(Employee)
          .values(batch)
          .orUpdate(
            [
              'type',
              'employee_categorie',
              'departement',
              'section',
              'line',
              'gender',
              'DOE',
              'division',
              'name',
              'firstname',
              'job_level',
              'employee_type',
              'designation',
              'site',
            ],
            ['matricule'],
          )
          .execute();
      }
      return {
        result: 'success',
        message: 'Master file imported successfully',
      };

    }
    await workbook.xlsx.load(file.buffer as any);
    // await workbook.xlsx.readFile(file.path);await workbook.xlsx.load(file.buffer as any);

    const worksheet = workbook.getWorksheet(1);

    if (!worksheet) {
      throw new Error('Aucune feuille trouvée dans le fichier Excel');
    }
    const headerRow = worksheet.getRow(1);

    const headerMap: Record<string, number> = {};

    headerRow.eachCell((cell, colNumber) => {
      const headerName = cell.value?.toString().trim().toLowerCase();
      if (headerName) {
        headerMap[headerName] = colNumber;
      }
    });

    // 2️⃣ Vérifier que les colonnes obligatoires existent
    const requiredColumns = ['emp id', 'type', 'division'];

    for (const column of requiredColumns) {
      if (!headerMap[column]) {
        throw new Error(`Missing column: ${column}`);
      }
    }
    const employees: Partial<Employee>[] = [];

    for (let i = 2; i <= worksheet.rowCount; i++) {
      const row = worksheet.getRow(i);

      employees.push({
        type: row.getCell(headerMap['type']).value?.toString(),
        employee_categorie: row.getCell(headerMap['category']).value?.toString(),
        departement: row.getCell(headerMap['dept']).value?.toString(),
        section: row.getCell(headerMap['sect']).value?.toString(),
        line: row.getCell(headerMap['line']).value?.toString(),
        matricule: row.getCell(headerMap['emp id']).value?.toString(),
        gender: row.getCell(headerMap['gender']).value?.toString(),
        DOE: row.getCell(headerMap['d.o.e']).value as Date,
        division: row.getCell(headerMap['division']).value?.toString(),
        name: row.getCell(headerMap['name']).value?.toString(),
        firstname: row.getCell(headerMap['firstname']).value?.toString(),
        job_level: row.getCell(headerMap['job level']).value?.toString(),
        employee_type: row.getCell(headerMap['Employee Type']).value?.toString() as EmployeeType,
        // job_post: row.getCell(headerMap['job post']).value?.toString(),
        designation: row.getCell(headerMap['designation']).value?.toString(),
        site: row.getCell(headerMap['sit']).value?.toString(),
      });
    }

    await this.employeeRepository
      .createQueryBuilder()
      .insert()
      .into(Employee)
      .values(employees)
      .orUpdate(
        [
          'type',
          'employee_categorie',
          'departement',
          'section',
          'line',
          'gender',
          'DOE',
          'division',
          'name',
          'firstname',
          'job_level',
          'employee_type',
          'designation',
          'site',
        ],
        ['matricule']
      )
      .execute();
    return {
      result: 'success',
      message: 'Master file imported successfully',
    };
  }

  async getEmployeeSolde(matricule: string, at: Date) {
    const year = at.getFullYear();
    const employee = await this.employeeRepository.findOne({ where: { matricule } });
    if (!employee) return { solde_cumul: 0, solde_pris: 0, solde_restant: 0 };

    const takenLeaves = await this.leaveRepository.find({
      where: {
        employee: { id: employee.id },
        status: LeaveStatus.APPROVED,
        leave_type: 'Local_Leave_AMD',
        start_date: LessThanOrEqual(at),
      },
    });


    // const takenLeavesMap = new Map<string, number>();

    // takenLeaves.forEach(async l => {
    //   const holidays = await this.getDaysTakenWithHoliday(l.start_date, l.end_date);
    //   const daysTaken = Number(l.daysTaken) - holidays;
    //   takenLeavesMap.set(l.employeeId, Number(daysTaken.toFixed(2)));
    //   // takenLeavesMap.set(l.employeeId, Number(l.daysTaken));
    // });
    // 3️⃣ Calcul solde cumulatif dynamique
    let soldeCumul = 0;

    const getCumul = (date: Date) => {
      let cumul = 0;
      for (let m = 0; m <= date.getMonth(); m++) {
        const daysInMonth = new Date(date.getFullYear(), m + 1, 0).getDate();

        if (m === date.getMonth()) {
          cumul += (2.5 / daysInMonth) * date.getDate();
        } else {
          cumul += 2.5;
        }
      }
      return cumul;
    }

    if (year < at.getFullYear()) {
      // année passée → solde plein
      soldeCumul = 2.5 * 12;
    } else if (year > at.getFullYear()) {
      // année future → rien
      soldeCumul = 0;
    } else {
      // année en cours → calcul journalier
      soldeCumul = getCumul(at);
    }

    const yearAfterDOE = new Date(employee.DOE);
    yearAfterDOE.setFullYear(yearAfterDOE.getFullYear() + 1);
    if (at.getFullYear() === yearAfterDOE.getFullYear()) {
      soldeCumul = soldeCumul - getCumul(yearAfterDOE);
    } else if (at.getFullYear() <= yearAfterDOE.getFullYear()) {
      soldeCumul = 0;
    }

    // const pris = takenLeavesMap.get(employee.id) || 0;
    let pris = 0;

    for (const leave of takenLeaves) {
      const holidays = await this.getDaysTakenWithHoliday(
        new Date(leave.start_date).toISOString().split('T')[0],
        new Date(leave.end_date).toISOString().split('T')[0],
      );

      pris +=
        this.calculateDaysBetween(
          new Date(leave.start_date),
          new Date(leave.end_date),
        ) - holidays;
    }
    const restant = soldeCumul - pris;

    const result = {
      ...employee,
      solde_cumul: Number(soldeCumul.toFixed(2)),
      solde_pris: Number(pris.toFixed(2)),
      solde_restant: Number(restant.toFixed(2)),
    };

    return result;
  }

  async searchForUser(q: string, user: any) {
    const allowedSites = this.getAllowedSites(user.site);
    const dbType = this.dataSource.options.type;

    const daysTakenExpression =
      dbType === 'mssql'
        ? 'SUM(DATEDIFF(day, leave.start_date, leave.end_date) + 1)'
        : 'SUM(DATEDIFF(leave.end_date, leave.start_date) + 1)';

    if (!q) return [];
    const year = new Date().getFullYear();
    const queryBuilder = this.employeeRepository
      .createQueryBuilder('e')
      .leftJoin('e.user', 'u')
      .where(
        '(e.matricule LIKE :q OR e.name LIKE :q OR e.firstname LIKE :q)',
        { q: `%${q}%` },
      )
      .andWhere('employee.is_active = :isActive AND employee.is_deleted = :isDeleted', { isActive: true, isDeleted: false })
      .andWhere('u.id IS NULL')
      .select([
        'e.id',
        'e.matricule',
        'e.name',
        'e.firstname',
        'e.line',
        'e.departement',
        'e.section',
        'e.site',
        'e.DOE',
      ])
      .take(10);

    if (user.role === UserRole.MANAGER) {
      queryBuilder.andWhere('e.manager = :managerId', { managerId: user.employee.id });
    } else {
      queryBuilder.andWhere('e.site IN (:...allowedSites)', { allowedSites });
    }

    const [data] = await queryBuilder.getManyAndCount();

    if (data.length === 0 || !data) return [];
    const date = new Date(data[0].DOE);
    date.setFullYear(date.getFullYear() + 1);
    let yearAfter3 = date.getFullYear();
    while (2026 - yearAfter3 > 3) {
      yearAfter3 = yearAfter3 + 3;
    }
    date.setFullYear(yearAfter3);

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const takenLeaves = await this.leaveRepository
      .createQueryBuilder('leave')
      .leftJoin('leave.employee', 'employee')
      .select('employee.id', 'employeeId')
      .addSelect('leave.start_date', 'start_date')
      .addSelect('leave.end_date', 'end_date')
      .addSelect(daysTakenExpression, 'daysTaken')
      .where('employee.id IN (:...employeeIds)', {
        employeeIds: data.map((e) => e.id),
      })
      .andWhere('leave.status = :status', {
        status: LeaveStatus.APPROVED,
      })
      .andWhere('leave.leave_type = :type', {
        type: 'Local_Leave_AMD',
      })
      .andWhere('YEAR(leave.start_date) = :year', {
        year,
      })
      .andWhere('leave.start_date <= :today', {
        today,
      })
      .andWhere('employee.site IN (:...allowedSites)', {
        allowedSites,
      })
      .groupBy('employee.id')
      .addGroupBy('leave.start_date')
      .addGroupBy('leave.end_date')
      .getRawMany();

    const takenPermissions = await this.leaveRepository
      .createQueryBuilder('leave')
      .leftJoin('leave.employee', 'employee')
      .select('employee.id', 'employeeId')
      .addSelect('leave.start_date', 'start_date')
      .addSelect('leave.end_date', 'end_date')
      .addSelect(daysTakenExpression, 'daysTaken')
      .where('employee.id IN (:...employeeIds)', {
        employeeIds: data.map((e) => e.id),
      })
      .andWhere('leave.status = :status', {
        status: LeaveStatus.APPROVED,
      })
      .andWhere('leave.leave_type = :type', {
        type: 'Permission_AMD',
      })
      .andWhere('YEAR(leave.start_date) = :year', {
        year,
      })
      .andWhere('leave.start_date <= :today', {
        today,
      })
      .andWhere('employee.site IN (:...allowedSites)', {
        allowedSites,
      })
      .groupBy('employee.id')
      .addGroupBy('leave.start_date')
      .addGroupBy('leave.end_date')
      .getRawMany();

    const takenLeavesMap = new Map<string, number>();
    const takenPermissionsMap = new Map<string, number>();

    for (const l of takenLeaves) {
      const holidays = await this.getDaysTakenWithHoliday(
        l.start_date,
        l.end_date,
      );

      const daysTaken = Number(l.daysTaken) - holidays;

      takenLeavesMap.set(
        l.employeeId,
        Number(daysTaken.toFixed(2)),
      );
    }

    for (const l of takenPermissions) {
      const holidays = await this.getDaysTakenWithHoliday(
        l.start_date,
        l.end_date,
      );

      const daysTaken = Number(l.daysTaken) - holidays;

      takenPermissionsMap.set(
        l.employeeId,
        Number(daysTaken.toFixed(2)),
      );
    }

    // 3️⃣ Calcul solde cumulatif dynamique
    let soldeCumul = 0;

    if (year < today.getFullYear()) {
      // année passée → solde plein
      soldeCumul = 2.5 * 12;
    } else if (year > today.getFullYear()) {
      // année future → rien
      soldeCumul = 0;
    } else {
      // année en cours → calcul journalier
      for (let m = 0; m <= today.getMonth(); m++) {
        const daysInMonth = new Date(year, m + 1, 0).getDate();

        if (m === today.getMonth()) {
          soldeCumul += (2.5 / daysInMonth) * today.getDate();
        } else {
          soldeCumul += 2.5;
        }
      }
    }

    // 4️⃣ Fusion finale
    const promises = data.map(async (emp) => {
      const cumulSolde = (await this.getEmployeeSolde(emp.matricule, today)).solde_cumul;
      const pris = takenLeavesMap.get(emp.id) || 0;
      const prisPermission = takenPermissionsMap.get(emp.id) || 0;
      const restant = cumulSolde - pris;

      const doeDate = new Date(emp.DOE);

      let soldeDebut = 0;
      if (year > doeDate.getFullYear() + 1) {
        const dateDebutCompte = new Date(doeDate.getFullYear() + 1, doeDate.getMonth(), doeDate.getDate());
        for (let i = dateDebutCompte.getFullYear(); i <= year; i += 3) {
          if (year - i < 3) {
            for (let y = i; y < year; y++) {
              soldeDebut += (await this.getEmployeeSolde(emp.matricule, new Date(y, 11, 31))).solde_restant;
            }
          }
        }
      }
      function estDernierJourDuMois(date: Date) {
        // 1. On récupère l'année et le mois de la date testée
        const annee = date.getFullYear();
        const mois = date.getMonth();

        // 2. On crée une date pour le jour suivant
        const demain = new Date(date);
        demain.setDate(date.getDate() + 1);

        // 3. Si le mois de "demain" est différent, c'est que "date" était le dernier jour
        return demain.getMonth() !== mois;
      }
      let soldeCumulMensuel = 2.5 * today.getMonth();

      if (estDernierJourDuMois(today)) {
        soldeCumulMensuel = 2.5 * (today.getMonth() + 1);
      }

      return {
        ...emp,
        solde_cumul: Number(cumulSolde.toFixed(2)),
        solde_cumul_mensuel: Number(soldeCumulMensuel.toFixed(2)),
        solde_debut: Number(soldeDebut.toFixed(2)),
        solde_pris: Number(pris.toFixed(2)),
        solde_pris_permission: Number(prisPermission.toFixed(2)),
        solde_restant: Number((restant + soldeDebut).toFixed(2)),
        solde_restant_mensuel: Number((soldeCumulMensuel - pris).toFixed(2)),
      };
    });

    // 2. Attends que TOUTES les promesses soient résolues
    const results = await Promise.all(promises);

    return results;
  }

  async search(q: string, user: any) {
    const allowedSites = this.getAllowedSites(user.site);
    if (!q) return [];
    const year = new Date().getFullYear();
    const queryBuilder = this.employeeRepository
      .createQueryBuilder('e')
      .where(
        '(e.matricule LIKE :q OR e.name LIKE :q OR e.firstname LIKE :q)',
        { q: `%${q}%` },
      )
      .andWhere('e.is_active = :isActive AND e.is_deleted = :isDeleted', { isActive: true, isDeleted: false })
      .select(['e.id', 'e.matricule', 'e.name', 'e.firstname', 'e.line', 'e.departement', 'e.section', 'e.site', 'e.section', 'e.DOE'])
      .take(10);

    if (user.role === UserRole.MANAGER) {
      queryBuilder.andWhere('e.manager = :managerId', { managerId: user.employee.id });
    } else {
      queryBuilder.andWhere('e.site IN (:...allowedSites)', { allowedSites });
    }

    const [data] = await queryBuilder.getManyAndCount();

    if (data.length === 0 || !data) return [];
    const date = new Date(data[0].DOE);
    date.setFullYear(date.getFullYear() + 1);
    let yearAfter3 = date.getFullYear();
    while (2026 - yearAfter3 > 3) {
      yearAfter3 = yearAfter3 + 3;
    }
    date.setFullYear(yearAfter3);

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const dbType = this.dataSource.options.type;

    const daysTakenExpression =
      dbType === 'mssql'
        ? 'SUM(DATEDIFF(day, leave.start_date, leave.end_date) + 1)'
        : 'SUM(DATEDIFF(leave.end_date, leave.start_date) + 1)';

    const takenLeaves = await this.leaveRepository
      .createQueryBuilder('leave')
      .leftJoin('leave.employee', 'employee')
      .select('employee.id', 'employeeId')
      .addSelect('leave.start_date', 'start_date')
      .addSelect('leave.end_date', 'end_date')
      .addSelect(
        daysTakenExpression,
        'daysTaken',
      )
      .where('employee.id IN (:...employeeIds)', {
        employeeIds: data.map((e) => e.id),
      })
      .andWhere('leave.status IN (:...status)', {
        status: [LeaveStatus.APPROVED, LeaveStatus.APPROVED_BY_MANAGER],
      })
      .andWhere('leave.leave_type = :type', {
        type: 'Local_Leave_AMD',
      })
      .andWhere('YEAR(leave.start_date) = :year', {
        year,
      })
      .andWhere('leave.start_date <= :today', {
        today,
      })
      .andWhere('employee.site IN (:...allowedSites)', {
        allowedSites,
      })
      .groupBy('employee.id')
      .addGroupBy('leave.start_date')
      .addGroupBy('leave.end_date')
      .getRawMany();

    const takenPermissions = await this.leaveRepository
      .createQueryBuilder('leave')
      .leftJoin('leave.employee', 'employee')
      .select('employee.id', 'employeeId')
      .addSelect('leave.start_date', 'start_date')
      .addSelect('leave.end_date', 'end_date')
      .addSelect(
        daysTakenExpression,
        'daysTaken',
      )
      .where('employee.id IN (:...employeeIds)', {
        employeeIds: data.map((e) => e.id),
      })
      .andWhere('leave.status IN (:...status)', {
        status: [LeaveStatus.APPROVED, LeaveStatus.APPROVED_BY_MANAGER],
      })
      .andWhere('leave.leave_type = :type', {
        type: 'Permission_AMD',
      })
      .andWhere('YEAR(leave.start_date) = :year', {
        year,
      })
      .andWhere('leave.start_date <= :today', {
        today,
      })
      .andWhere('employee.site IN (:...allowedSites)', {
        allowedSites,
      })
      .groupBy('employee.id')
      .addGroupBy('leave.start_date')
      .addGroupBy('leave.end_date')
      .getRawMany();

    const takenLeavesMap = new Map<string, number>();
    const takenPermissionsMap = new Map<string, number>();

    takenLeaves.forEach(async l => {
      const holidays = await this.getDaysTakenWithHoliday(l.start_date, l.end_date);
      const daysTaken = Number(l.daysTaken) - holidays;
      takenLeavesMap.set(l.employeeId, Number(daysTaken.toFixed(2)));
      // takenLeavesMap.set(l.employeeId, Number(l.daysTaken));
    });

    takenPermissions.forEach(async l => {
      const holidays = await this.getDaysTakenWithHoliday(l.start_date, l.end_date);
      const daysTaken = Number(l.daysTaken) - holidays;
      takenPermissionsMap.set(l.employeeId, Number(daysTaken.toFixed(2)));
      // takenLeavesMap.set(l.employeeId, Number(l.daysTaken));
    });

    // 3️⃣ Calcul solde cumulatif dynamique
    let soldeCumul = 0;

    if (year < today.getFullYear()) {
      // année passée → solde plein
      soldeCumul = 2.5 * 12;
    } else if (year > today.getFullYear()) {
      // année future → rien
      soldeCumul = 0;
    } else {
      // année en cours → calcul journalier
      for (let m = 0; m <= today.getMonth(); m++) {
        const daysInMonth = new Date(year, m + 1, 0).getDate();

        if (m === today.getMonth()) {
          soldeCumul += (2.5 / daysInMonth) * today.getDate();
        } else {
          soldeCumul += 2.5;
        }
      }
    }

    // 4️⃣ Fusion finale
    const promises = data.map(async (emp) => {
      const cumulSolde = (await this.getEmployeeSolde(emp.matricule, today)).solde_cumul;
      const pris = takenLeavesMap.get(emp.id) || 0;
      const prisPermission = takenPermissionsMap.get(emp.id) || 0;
      const restant = cumulSolde - pris;

      const doeDate = new Date(emp.DOE);

      let soldeDebut = 0;
      if (year > doeDate.getFullYear() + 1) {
        const dateDebutCompte = new Date(doeDate.getFullYear() + 1, doeDate.getMonth(), doeDate.getDate());
        for (let i = dateDebutCompte.getFullYear(); i <= year; i += 3) {
          if (year - i < 3) {
            for (let y = i; y < year; y++) {
              soldeDebut += (await this.getEmployeeSolde(emp.matricule, new Date(y, 11, 31))).solde_restant;
            }
          }
        }
      }
      function estDernierJourDuMois(date: Date) {
        // 1. On récupère l'année et le mois de la date testée
        const annee = date.getFullYear();
        const mois = date.getMonth();

        // 2. On crée une date pour le jour suivant
        const demain = new Date(date);
        demain.setDate(date.getDate() + 1);

        // 3. Si le mois de "demain" est différent, c'est que "date" était le dernier jour
        return demain.getMonth() !== mois;
      }
      let soldeCumulMensuel = 2.5 * today.getMonth();

      if (estDernierJourDuMois(today)) {
        soldeCumulMensuel = 2.5 * (today.getMonth() + 1);
      }

      return {
        ...emp,
        solde_cumul: Number(cumulSolde.toFixed(2)),
        solde_cumul_mensuel: Number(soldeCumulMensuel.toFixed(2)),
        solde_debut: Number(soldeDebut.toFixed(2)),
        solde_pris: Number(pris.toFixed(2)),
        solde_pris_permission: Number(prisPermission.toFixed(2)),
        solde_restant: Number((restant + soldeDebut).toFixed(2)),
        solde_restant_mensuel: Number((soldeCumulMensuel - pris).toFixed(2)),
      };
    });

    // 2. Attends que TOUTES les promesses soient résolues
    const results = await Promise.all(promises);

    return results;
  }

  async getActiveEmployeesNotOnLeave(date: Date): Promise<number> {
    const today = new Date(date).toISOString().split('T')[0]; // YYYY-MM-DD

    return await this.employeeRepository
      .createQueryBuilder('employee')
      .where('employee.is_active = :isActive', { isActive: true })
      .andWhere('employee.is_deleted = :isDeleted', { isDeleted: false })
      .andWhere(qb => {
        const subQuery = qb
          .subQuery()
          .select('1')
          .from(Leave, 'leave')
          .where('leave.employee_id = employee.id')
          .andWhere('leave.status = :status')
          .andWhere(':today BETWEEN leave.start_date AND leave.end_date')
          .getQuery();

        return `NOT EXISTS ${subQuery}`;
      })
      .setParameter('status', 'APPROVED') // ou LeaveStatus.APPROVED
      .setParameter('today', today)
      .getCount();
  }

  async getEmployeesOnLeave(date: Date): Promise<number> {
    const today = new Date(date).toISOString().split('T')[0];

    return await this.employeeRepository
      .createQueryBuilder('employee')
      .innerJoin(
        'employee.leaves',
        'leave',
        `
      leave.status = :status
      AND :today BETWEEN leave.start_date AND leave.end_date
      `,
        {
          status: 'APPROVED', // ou LeaveStatus.APPROVED
          today,
        },
      )
      .where('employee.is_active = :isActive', { isActive: true })
      .andWhere('employee.is_deleted = :isDeleted', { isDeleted: false })
      .distinct(true) // évite les doublons si un employé a plusieurs leaves
      .getCount();
  }

  private calculateSoldeCumulFromDate(
    startDate: Date,
    carriedDays: number,
    targetDate: Date,
  ): number {

    let solde = carriedDays;

    let current = new Date(startDate);

    while (
      current.getFullYear() < targetDate.getFullYear() ||
      (
        current.getFullYear() === targetDate.getFullYear() &&
        current.getMonth() < targetDate.getMonth()
      )
    ) {
      solde += 2.5;

      current = new Date(
        current.getFullYear(),
        current.getMonth() + 1,
        current.getDate(),
      );
    }

    if (
      current.getFullYear() === targetDate.getFullYear() &&
      current.getMonth() === targetDate.getMonth()
    ) {
      const daysInMonth = new Date(
        current.getFullYear(),
        current.getMonth() + 1,
        0,
      ).getDate();

      solde += (2.5 / daysInMonth) * targetDate.getDate();
    }

    return Number(solde.toFixed(2));
  }

  private calculateDaysBetween(startDate: Date | string, endDate: Date | string): number {
    const start = new Date(startDate);
    const end = new Date(endDate);

    // On ignore les heures
    start.setHours(0, 0, 0, 0);
    end.setHours(0, 0, 0, 0);

    const diff = end.getTime() - start.getTime();

    // +1 car les deux dates sont incluses
    return Math.floor(diff / (1000 * 60 * 60 * 24)) + 1;
  }

  async getDaysTakenWithHoliday(startDate: string, endDate: string) {

    const holidays = await this.holidayService.findBetweenDate(startDate, endDate);

    const daysTakenWithHoliday = holidays.length;

    return daysTakenWithHoliday;
  }

  async getNextFreeSlot() {
    return await await this.employeeRepository.find({
      where: { fingerprintId: Not(IsNull()) },
      select: ['fingerprintId'],
    });
  }

  async findOneByFingerprint(fingerprintId: number) {
    return await this.employeeRepository.findOne({ where: { fingerprintId: fingerprintId } });
  }

  async findOneByUserId(idUser: string) {
    return await this.employeeRepository.findOne({
      where: { user: { id: idUser } },
      relations: ['manager', 'user']
    });
  }

  async save(employee: Employee) {
    return await this.employeeRepository.save(employee)
  }

  async findOneActiveByMatricule(matricule: string) {
    return await this.employeeRepository.findOne({
      where: { matricule: matricule, is_active: true },
      relations: ['manager']
    });
  }

  async countAtiveEmployees() {
    return await this.employeeRepository.count({
      where: {
        is_active: true,
        // is_deleted: false,
      },
    });
  }

  async getOnGoingLeaves(date: Date) {
    const dt = new Date(date).toISOString().split('T')[0];
    return await this.employeeRepository
      .createQueryBuilder('employee')
      .innerJoin(
        'employee.leaves',
        'leave',
        `
      leave.status = :status
      AND :today BETWEEN leave.start_date AND leave.end_date
      `,
        {
          status: 'APPROVED',
          today: dt,
        },
      )
      .andWhere('employee.is_active = :is_active', {
        is_active: true,
      })
      .andWhere('employee.is_deleted = :is_deleted', {
        is_deleted: false,
      })
      .distinct(true)
      .getCount();
  }

  async getSectionsList() {
    return await this.employeeRepository
      .createQueryBuilder("employee")
      .select("employee.section", "section")
      .addSelect("COUNT(employee.id)", "total")
      .where('employee.is_active = :isActive AND employee.is_deleted = :isDeleted', { isActive: true, isDeleted: false })
      .groupBy("employee.section")
      .getRawMany();
  }

  async findEmployees(line?: string, section?: string, division?: string, site?: string, order?: FindOptionsOrderValue) {
    return await this.employeeRepository.find({
      where: {
        line,
        section,
        division,
        site,
        is_active: true,
        is_deleted: false
      },
      order: { matricule: order },
    });
  }

  async findByManagerLineSection(managerId: string, line?: string, section?: string, division?: string, site?: string, order?: FindOptionsOrderValue) {
    return await this.employeeRepository.find({
      where: {
        line,
        section,
        division,
        site,
        manager: { id: managerId },
        is_active: true,
        is_deleted: false
      },
      order: { matricule: order },
    });
  }

  async findByManager(managerId: string) {
    return await this.employeeRepository.find({
      where: {
        manager: {
          id: managerId
        },
        is_active: true,
        is_deleted: false
      },
      relations: {
        manager: true
      }
    });
  }

  async findOneByMatricule(matricule: string) {
    return this.employeeRepository.findOneBy({ matricule });
  }

  async findOneByName(name: string) {
    return this.employeeRepository.findOneBy({ name });
  }

  async findByLine(line: string) {
    return this.employeeRepository.findBy({ line });
  }

  async findBySection(section: string) {
    return this.employeeRepository.findBy({ section });
  }

  async findByLineAndSection(line: string, section: string) {
    return this.employeeRepository.findBy({ line, section });
  }

}
