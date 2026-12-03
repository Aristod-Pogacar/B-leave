import { IsNotEmpty, IsString, MinLength } from 'class-validator';
import { CreateSecurityAccountDto } from './create-security-account.dto';

export class CreateSecurityAccountPageDto extends CreateSecurityAccountDto {

    @IsString()
    @IsNotEmpty()
    @MinLength(8)
    confirmPassword: string;

}