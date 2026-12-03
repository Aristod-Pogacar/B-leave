import { EmployeeHistory } from '../../employee-history/entities/employee-history.entity';
import { Leave } from '../../leave/entities/leave.entity';
import { Permission2h } from '../../permission2h/entities/permission2h.entity';
import { SmiaOstie } from '../../smia_ostie/entities/smia_ostie.entity';
import { User } from '../../user/entities/user.entity';
import { Entity, PrimaryGeneratedColumn, Column, OneToMany, ManyToOne, JoinColumn, Index, OneToOne } from 'typeorm';
import { CarriedForward } from '../../carried-forward/entities/carried-forward.entity';

export enum EmployeeType {
    DM = 'Direct Machinist',
    IND = 'Indirect',
    DNM = 'Direct Non Machinist',
}
export interface ExternalEmployee {
    Contract?: {
        idContract?: number;
        idPers?: number;
        matricule?: string | number;
        type?: string | null;
        categories?: string | null;
        salaire?: number | null;
    };

    InfoFacotry?: {
        idFactory?: number;
        idPers?: number;
        matricule?: string | number;
        departement?: string | null;
        fonction?: string | null;
        date_debut?: string | null;
        date_fin?: string | null;
        ligne?: string | null;
        site?: string | null;
        type_contrat?: string | null;
    };

    perssonel?: {
        id?: number;
        nom?: string | null;
        prenom?: string | null;
        sexe?: string | null;
        status?: string | null;
        exited_at?: string | null;
    };
}

@Entity('employees')
export class Employee {
    @PrimaryGeneratedColumn('uuid')
    id!: string;

    @Column()
    departement!: string;

    @Column()
    section!: string;

    @Column()
    line!: string;

    @Column({ unique: true })
    matricule!: string;

    @Column()
    gender!: string;

    @Column({ type: 'date' })
    DOE!: Date;

    @Column({ type: 'date', nullable: true })
    DOR?: Date | null;

    @Column()
    division!: string;

    @Column()
    name!: string;

    @Column({ nullable: true })
    firstname?: string;

    @Column()
    job_level!: string;

    @Column({ nullable: true })
    employee_type?: EmployeeType;

    @Column()
    designation!: string;

    @Column()
    site!: string;

    @Column()
    type!: string;

    @Column({ default: "CDI" })
    contract_type!: string;

    @Column({ nullable: true })
    employee_categorie?: string;

    @Column({ default: false })
    is_deleted!: boolean;

    @Column({ default: true })
    is_active!: boolean;

    @OneToMany(() => Leave, leave => leave.employee, { onDelete: 'NO ACTION', onUpdate: 'CASCADE' })
    leaves: Leave[];

    @OneToMany(() => Permission2h, permission2h => permission2h.employee, { onDelete: 'NO ACTION' })
    permission2h: Permission2h[];

    @OneToMany(() => SmiaOstie, smia_ostie => smia_ostie.employee, { onDelete: 'NO ACTION' })
    smia_ostie: SmiaOstie[];

    @Index()
    @ManyToOne(() => Employee, manager => manager.subordinates, { nullable: true })
    @JoinColumn({ name: 'manager_id' })
    manager?: Employee | null;

    @Column()
    app_password!: string;

    @Column()
    onehr_password!: string;

    @OneToMany(() => EmployeeHistory, employeeHistory => employeeHistory.employee, { onDelete: 'NO ACTION' })
    histories: EmployeeHistory[];

    @Column({ type: 'int', nullable: true })
    fingerprintId?: number | null;

    @Column({ type: 'varchar', nullable: true })
    deviceId?: string | null;

    @OneToOne(() => User, user => user.employee, { nullable: true, onDelete: 'SET NULL' })
    user?: User;

    @OneToMany(() => Employee, employee => employee.manager)
    subordinates: Employee[];

    @OneToMany(() => CarriedForward, (carriedForward) => carriedForward.employee)
    carriedForwards: CarriedForward[];
}