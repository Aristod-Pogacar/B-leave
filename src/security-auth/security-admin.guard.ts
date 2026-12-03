import {
    Injectable,
    CanActivate,
    ExecutionContext,
    ForbiddenException,
} from '@nestjs/common';
import { SecurityRole } from 'src/security-account/entities/security-account.entity';

@Injectable()
export class SecurityAdminGuard implements CanActivate {

    canActivate(context: ExecutionContext): boolean {

        const request = context.switchToHttp().getRequest();

        const account = request.session?.securityAccount;

        if (!account || account.role !== SecurityRole.ADMIN) {
            throw new ForbiddenException(
                'Vous ne disposez pas des autorisations nécessaires.'
            );
        }

        return true;
    }
}