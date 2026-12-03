import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';

@Injectable()
export class SecurityAuthGuard implements CanActivate {

  canActivate(context: ExecutionContext): boolean {

    const request = context.switchToHttp().getRequest();

    const securityAccount = request.session?.securityAccount;

    if (!securityAccount) {
      throw new UnauthorizedException(
        'Vous devez vous connecter pour accéder à cette ressource.'
      );
    }

    return true;
  }
}