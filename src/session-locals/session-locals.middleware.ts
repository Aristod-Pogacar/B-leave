import { Injectable, NestMiddleware } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';

@Injectable()
export class SessionLocalsMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction) {
    const session = req.session;

    res.locals.user = session?.user ?? null;
    res.locals.securityAccount = session?.securityAccount ?? null;

    next();
  }
}