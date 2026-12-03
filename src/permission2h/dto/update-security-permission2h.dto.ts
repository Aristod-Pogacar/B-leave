
import { IsNotEmpty, IsString, Matches } from "class-validator";

export class UpdateSecurityPermission2hDto {

    @IsString()
    @IsNotEmpty()
    @Matches(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/, {
        message: "Invalid time format. Expected HH:mm or HH:mm:ss"
    })
    time: string;

}
