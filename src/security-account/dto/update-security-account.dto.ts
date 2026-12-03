import { PartialType } from '@nestjs/mapped-types';
import { CreateSecurityAccountDto } from './create-security-account.dto';

export class EditSecurityAccountDto extends PartialType(
    CreateSecurityAccountDto,
) { }
