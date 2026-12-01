import { IsString, IsDate, IsNotEmpty } from 'class-validator';
import { Type } from 'class-transformer';

export class CertificateRequestDto {
    @IsString()
    @IsNotEmpty()
    matricule!: string;

    @IsString()
    @IsNotEmpty()
    site!: string;

    @IsString()
    @IsNotEmpty()
    employee_name!: string;

    @IsString()
    @IsNotEmpty()
    employee_classification!: string;

    @IsString()
    @IsNotEmpty()
    employee_job_title!: string;

    @Type(() => Date)
    @IsDate()
    @IsNotEmpty()
    contract_start_date!: Date;

    @Type(() => Date)
    @IsDate()
    contract_end_date?: Date;

    @IsString()
    @IsNotEmpty()
    contract_type!: string;
}