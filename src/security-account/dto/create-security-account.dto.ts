import {
    IsEmail,
    IsEnum,
    IsNotEmpty,
    IsOptional,
    IsString,
    MinLength,
} from 'class-validator';
import { SecurityRole } from '../entities/security-account.entity';
import { Site } from 'src/user/entities/user.entity';

export class CreateSecurityAccountDto {
    @IsString()
    @IsNotEmpty()
    name: string;

    @IsOptional()
    @IsString()
    firstname?: string;

    @IsString()
    @IsNotEmpty()
    username: string;

    @IsOptional()
    @IsString()
    telephone?: string;

    @IsOptional()
    @IsEmail()
    email?: string;

    @IsString()
    @MinLength(8)
    password: string;

    @IsOptional()
    @IsEnum(Site)
    site?: Site;

    @IsEnum(SecurityRole)
    role: SecurityRole;
}
