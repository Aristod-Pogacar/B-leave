import { Injectable, NotFoundException } from '@nestjs/common';
import { CreateLeaveDto } from './dto/create-leave.dto';
import { UpdateLeaveDto } from './dto/update-leave.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { Response } from 'express';
import { Between, In, IsNull, LessThanOrEqual, MoreThanOrEqual, Repository } from 'typeorm';
import { Employee } from '../../employee/entities/employee.entity';
import { Leave, LeaveStatus, WithdrawStatus } from '../../leave/entities/leave.entity';
import { MailerService } from '@nestjs-modules/mailer';
import { ConfigService } from '@nestjs/config';
import { EmployeeService } from '../../employee/employee.service';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { LeaveCreatedEvent } from '../../notification/events/leave-created.event';
import { UserService } from '../../user/user.service';
import { UserRole } from 'src/user/entities/user.entity';

@Injectable()
export class LeaveService {
  constructor(
    @InjectRepository(Leave)
    private readonly leaveRepository: Repository<Leave>,
    @InjectRepository(Employee)
    private readonly mailerService: MailerService,
    private readonly configService: ConfigService,
    private readonly employeeService: EmployeeService,
    private readonly eventEmitter: EventEmitter2,
    private readonly userService: UserService,
  ) { }

  async findAllHistory(matricule: string) {
    const employee = await this.employeeService.findOneActiveByMatricule(matricule)

    if (!employee) {
      return null;
    }

    const leaves = await this.leaveRepository.find({
      where: {
        employee: {
          matricule,
          is_active: true,
          is_deleted: false
        },
        status: In([LeaveStatus.APPROVED, LeaveStatus.PENDING, LeaveStatus.APPROVED_BY_MANAGER]),
      },
      order: { created_at: 'DESC' },
      relations: ['employee']
    });

    console.log("LEAVES:", leaves)

    return leaves;
  }

  async getNonApprouvedLeaves(
    user: any,
    typeLeaves: string[] = ['Local_Leave_AMD', 'Indisponibilite_AMD']
  ) {
    var leaves: Leave[];

    const today = new Date();

    if (user.role === UserRole.PAYROLL || user.role === UserRole.ADMIN) {
      leaves = await this.leaveRepository.find({
        where: {
          employee: {
            is_active: true,
            is_deleted: false
          },
          status: LeaveStatus.APPROVED_BY_MANAGER,
          approver1: IsNull(),
          leave_type: In(typeLeaves)
        },
        relations: [
          'employee',
          'employee.manager',
          'employee.manager.manager'
        ],
        order: { created_at: 'ASC' }
      });

      return leaves.filter(leave => {
        const start = new Date(leave.start_date);

        const daysBefore = Math.ceil(
          (start.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
        );

        return daysBefore <= 1;
      });
    } else if (user.role === UserRole.HR_LEAD) {
      leaves = await this.leaveRepository.find({
        where: {
          employee: {
            is_active: true,
            is_deleted: false
          },
          status: LeaveStatus.PENDING,
          leave_type: In(typeLeaves)
        },
        relations: [
          'employee',
          'employee.manager',
          'employee.manager.manager'
        ],
        order: { created_at: 'ASC' }
      });

      return leaves.filter(leave => {
        const start = new Date(leave.start_date);

        const daysBefore = Math.ceil(
          (start.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
        );

        return daysBefore <= 1;
      });
    } else if (user.role === UserRole.PRODUCTION_MANAGER) {
      leaves = await this.leaveRepository.find({
        where: {
          employee: {
            is_active: true,
            is_deleted: false
          },
          status: LeaveStatus.PENDING,
          leave_type: In(typeLeaves)
        },
        relations: [
          'employee',
          'employee.manager',
          'employee.manager.manager'
        ],
        order: { created_at: 'ASC' }
      });

      return leaves.filter(leave => {
        const start = new Date(leave.start_date);

        const daysBefore = Math.ceil(
          (start.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
        );

        return daysBefore <= 3;
      });
    } else if (user.role === UserRole.SUPERADMIN) {
      leaves = await this.leaveRepository.find({
        where: {
          employee: {
            is_active: true,
            is_deleted: false
          },
          status: LeaveStatus.PENDING,
          leave_type: In(typeLeaves)
        },
        relations: [
          'employee',
          'employee.manager',
          'employee.manager.manager'
        ],
        order: { created_at: 'ASC' }
      });
      return leaves
    } else {
      const employee = await this.employeeService.findOneByUserId(user.id)
      // const employee = await this.employeeRepository.findOne({
      //   where: { user: { id: user.id } },
      //   relations: ['manager', 'user']
      // });

      if (!employee) return [];

      leaves = await this.leaveRepository.find({
        where: {
          employee: {
            manager: [
              { id: employee.id },
              { manager: { id: employee.id } }
            ],
            is_active: true,
            is_deleted: false
          },
          status: LeaveStatus.PENDING,
          leave_type: In(typeLeaves)
        },
        relations: [
          'employee',
          'employee.manager',
          'employee.manager.manager'
        ],
        order: { created_at: 'ASC' }
      });

      return leaves.filter(leave => {
        const start = new Date(leave.start_date);

        const daysBefore = Math.ceil(
          (start.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
        );

        // Manager direct
        if (leave.employee.manager?.id === employee.id) {
          return true;
        }

        // Manager N+2
        if (leave.employee.manager?.manager?.id === employee.id) {
          return daysBefore <= 5;
        }

        return false;
      });
    }
  }

  async approveLeave(leaveId: string, approuverMatricule: string) {
    const user = await this.userService.findOneByMatricule(approuverMatricule);
    const leave = await this.leaveRepository.findOne({ where: { id: leaveId } });
    if (!leave) {
      throw new NotFoundException('Leave not found');
    }
    if (user?.role == UserRole.MANAGER || user?.role == UserRole.PRODUCTION_MANAGER) { leave.approver = user; leave.status = LeaveStatus.APPROVED_BY_MANAGER; }
    if (user?.role == UserRole.ADMIN || user?.role == UserRole.PAYROLL) { leave.approver1 = user; leave.status = LeaveStatus.APPROVED; }

    leave.approved_date = new Date();
    return this.leaveRepository.save(leave);
  }

  async rejectLeave(leaveId: string, approuverMatricule: string) {
    const user = await this.userService.findOneByMatricule(approuverMatricule);
    const leave = await this.leaveRepository.findOne({ where: { id: leaveId } });
    if (!leave) {
      throw new NotFoundException('Leave not found');
    }
    leave.approver = user;
    leave.approved_date = new Date();
    leave.status = LeaveStatus.REJECTED;
    return this.leaveRepository.save(leave);
  }


  async create(createLeaveDto: CreateLeaveDto, res: any) {

    const employee = await this.employeeService.findOneActiveByMatricule(createLeaveDto.employee);
    // const employee = await this.employeeRepository.findOne({
    //   where: { matricule: createLeaveDto.employee, is_active: true },
    //   relations: ['manager']
    // });

    if (!employee) {
      return res.status(400).json({ message: 'Employee not found' });
    }

    if (createLeaveDto.leave_type == 'Permission_AMD') {

      const d1 = new Date(createLeaveDto.start_date.getFullYear(), 11, 31);
      const d2 = new Date(createLeaveDto.start_date.getFullYear(), 11, 31);

      const permissionList = await this.leaveRepository.find({
        where: { employee, status: LeaveStatus.APPROVED, start_date: Between(d1, d2) }
      });

      var permissionCount = 0;
      permissionList.forEach(permission => {
        permissionCount += permission.duration;
      });

      const nbDate = createLeaveDto.end_date.getTime() - createLeaveDto.start_date.getTime();
      const days_taken = (nbDate / (1000 * 60 * 60 * 24)) + 1;

      if ((permissionCount + days_taken) > 10) {
        console.log("Permission solde:", (10 - permissionCount));

        return res.status(400).json({ message: 'Permission solde not enough', solde_left: (10 - permissionCount) });
      }
    }

    const date1 = createLeaveDto.start_date.toISOString().split('T')[0];
    const date2 = createLeaveDto.end_date.toISOString().split('T')[0];
    const overlappingLeave = await this.leaveRepository.find({
      where: {
        employee: {
          id: employee.id,
        },
        start_date: LessThanOrEqual(new Date(date2)),
        end_date: MoreThanOrEqual(new Date(date1)),
        status: In([
          LeaveStatus.APPROVED,
          LeaveStatus.PENDING,
        ]),
      },
    });
    if (overlappingLeave.length > 0) {
      console.log("Leaves overlap");

      return res.status(400).json({ message: 'Leave dates overlap with existing leave' });
    }

    const startDate = new Date(createLeaveDto.start_date);
    const endDate = new Date(createLeaveDto.end_date);

    if (startDate > endDate) {
      console.log("Start date is after end date");

      return res.status(400).json({ message: 'Start date is after end date' });
    }

    const nbDate = endDate.getTime() - startDate.getTime();
    const duration = (nbDate / (1000 * 60 * 60 * 24)) + 1;

    if (createLeaveDto.leave_type == 'Local_Leave_AMD') {
      const employeeSolde = await this.employeeService.getEmployeeSolde(employee.matricule, createLeaveDto.start_date);
      if ((employeeSolde.solde_restant - duration) < 0) {
        console.log('Local leave solde not enough:', employeeSolde.solde_restant);

        return res.status(400).json({ message: 'Local leave solde not enough', solde_left: employeeSolde.solde_restant });
      }
    }

    const leave = await this.leaveRepository.create({
      ...createLeaveDto,
      employee,
      duration,
    });

    const leaveSaved = await this.leaveRepository.save(leave);
    var email: string[] = [];
    const manager = employee.manager;
    if (manager) {
      const managerUser = await this.userService.findOneByMatricule(manager.matricule);
      if (managerUser) email.push(managerUser.email);
    }
    const emailAdress = this.configService.get<string>('EMAIL_ADRESS')
    const emailPassword = this.configService.get<string>('EMAIL_PASSWORD')
    console.log("EMAIL:", email);
    if (email.length > 0) {
      if (emailAdress && emailPassword) {
        //     await this.mailerService.sendMail({
        //       to: email,
        //       subject: 'Leave request',
        //       text: 'Leave request',
        //       html: `
        //   <div style="font-family: Arial, sans-serif; font-size: 14px; color: #333; line-height: 1.6;">
        //     <p>
        //       Dear <strong>${manager?.name + " " + manager?.firstname}</strong>,
        //     </p>
        //     <p>
        //       <strong>${employee.name + " " + employee.firstname + " (Emp Code - " + employee.matricule + ")"}</strong> has submitted a leave request.
        //     </p>
        //     <p>
        //       <strong>Leave details are:</strong>
        //     </p>
        //     <p>
        //     <table>
        //       <tr>
        //         <td>Leave type</td>
        //         <td>${leaveSaved.leave_type}</td>
        //       </tr>
        //       <tr>
        //         <td>No. of days taken</td>
        //         <td>${leaveSaved.duration}</td>
        //       </tr>
        //       <tr>
        //         <td>Leave duration</td>
        //         <td>${new Date(leaveSaved.start_date).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }) + " to " + new Date(leaveSaved.end_date).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}</td>
        //       </tr>
        //       <tr>
        //         <td>Leave reason</td>
        //         <td>${leaveSaved.reason}</td>
        //       </tr>
        //     </table>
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
    this.eventEmitter.emit(
      'leave.created',
      new LeaveCreatedEvent(leave.id),
    );

    return res.status(200).json(leaveSaved);
  }

  findAll() {
    return `This action returns all leave`;
  }

  async findOne(id: string) {
    return await this.leaveRepository.findOne({ where: { id }, relations: ['employee'] });
  }

  update(id: number, updateLeaveDto: UpdateLeaveDto) {
    return `This action updates a #${id} leave`;
  }

  remove(id: number) {
    return `This action removes a #${id} leave`;
  }
}
