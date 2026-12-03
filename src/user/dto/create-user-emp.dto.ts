import { IsDate, IsEnum, IsNotEmpty, IsOptional, IsString } from "class-validator";
import { Site, UserRole } from "../entities/user.entity";

export class CreateUserEmpDto {

    @IsString()
    matricule!: string;

    @IsString()
    username!: string;

    @IsString()
    employee_site!: string;

    @IsString()
    name!: string;

    @IsString()
    @IsOptional()
    firstname?: string;

    @IsString()
    job_post!: string;

    @IsString()
    @IsOptional()
    email?: string;

    @IsDate()
    @IsOptional()
    DOE?: Date;

    @IsString()
    gender!: string;

    @IsString()
    @IsOptional()
    adress?: string;

    @IsString()
    @IsOptional()
    phone?: string;

    @IsString()
    user_site!: string;

    @IsString()
    password!: string;

    @IsString()
    confirmPassword!: string;

    @IsString()
    departement!: string;

}
