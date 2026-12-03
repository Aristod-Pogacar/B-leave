import { Site } from "src/user/entities/user.entity";
import { Column, Entity, PrimaryGeneratedColumn } from "typeorm";

export enum SecurityRole {
    USER = 'USER',
    ADMIN = 'ADMIN',
}

@Entity('securityaccount')
export class SecurityAccount {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ nullable: false })
    name: string;

    @Column({ nullable: true })
    firstname: string;

    @Column({ nullable: false })
    username: string;

    @Column({ nullable: true })
    telephone: string;

    @Column({ nullable: true })
    email: string;

    @Column({ nullable: false })
    password: string;

    @Column({ default: SecurityRole.USER })
    role: SecurityRole;

    @Column({
        type: "varchar",
        length: 30,
        nullable: false,
        default: "ABE 1",
    })
    site: Site;

    @Column({ default: true })
    isActive: boolean;
}
