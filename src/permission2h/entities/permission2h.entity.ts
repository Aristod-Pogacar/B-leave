
import { Column, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from "typeorm";
import { Employee } from "../../employee/entities/employee.entity";
import { User } from "../../user/entities/user.entity";
import { SecurityAccount } from "../../security-account/entities/security-account.entity";
import { LeaveStatus } from "../../leave/entities/leave.entity";

@Entity()
export class Permission2h {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ type: 'varchar', nullable: true })
    reason: string;

    @Column({ type: 'date', nullable: true })
    date: Date;

    @Column({ type: 'time' })
    expectedStartTime: string;

    @Column({ type: 'time' })
    expectedEndTime: string;

    // Heure réelle de sortie
    @Column({ type: 'time', nullable: true })
    startTime: string;

    // Heure réelle de retour
    @Column({ type: 'time', nullable: true })
    endTime: string;

    @ManyToOne(() => SecurityAccount, { nullable: true })
    @JoinColumn({ name: 'exit_security_account_id' })
    exitSecurityAccount: SecurityAccount;

    @ManyToOne(() => SecurityAccount, { nullable: true })
    @JoinColumn({ name: 'return_security_account_id' })
    returnSecurityAccount: SecurityAccount;

    @ManyToOne(() => Employee, (employee) => employee.permission2h, { eager: true })
    @JoinColumn({ name: 'employee_matricule', referencedColumnName: 'matricule' })
    employee: Employee;

    @Column({ type: 'datetime2', nullable: true })
    hr_approved_date?: Date;

    @ManyToOne(() => User, user => user.leaves)
    @JoinColumn({ name: 'hr_approver_id' })
    hr_approver?: User;

    @Column({ type: Boolean, default: false })
    hr_approuved: Boolean;

    @Column({ type: 'datetime2', nullable: true })
    approved_date?: Date;

    @ManyToOne(() => User, user => user.leaves)
    @JoinColumn({ name: 'approver_id' })
    approver?: User;

    @Column({ type: Boolean, default: false })
    manager_approuved: Boolean;

    @Column({ default: LeaveStatus.PENDING })
    status: LeaveStatus;

    @Column({ type: 'datetime2', default: () => 'CURRENT_TIMESTAMP' })
    applied_at: Date;
}
