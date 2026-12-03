import { IsNotEmpty, IsString } from 'class-validator';

export class LoginSecurityAccountDto {
    @IsString()
    @IsNotEmpty()
    username: string;

    @IsString()
    @IsNotEmpty()
    password: string;
}
