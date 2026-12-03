import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';

@Injectable()
export class ApiAuthGuard implements CanActivate {

  canActivate(context: ExecutionContext): boolean {

    const request = context.switchToHttp().getRequest();

    const user = request.session?.user;

    if (!user) {
      throw new UnauthorizedException({
        message: "Need credential"
      });
    }

    return true;
  }
}