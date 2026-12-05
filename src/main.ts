import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

import { NotFoundFilter } from './not-found.filter';
import { NestExpressApplication } from '@nestjs/platform-express';

import { join } from 'path';
import { ValidationPipe } from '@nestjs/common';
import { WsAdapter } from '@nestjs/platform-ws';

import {
  userSessionMiddleware
} from './common/middleware/user-session.middleware';

import {
  securitySessionMiddleware
} from './common/middleware/security-session.middleware';


async function bootstrap() {

  const app = await NestFactory.create<NestExpressApplication>(
    AppModule
  );

  app.set('trust proxy', 1);

  app.setBaseViewsDir(join(__dirname, '..', 'views'));
  app.setViewEngine('ejs');

  app.useStaticAssets(join(__dirname, '..', 'public'));

  // CORS - Ouvert à toutes les origines
  app.enableCors({
    origin: true,
    methods: [
      'GET',
      'POST',
      'PUT',
      'PATCH',
      'DELETE',
      'OPTIONS',
    ],
    credentials: true,
  });

  // // CORS
  // app.enableCors({
  //   origin: [
  //     'http://localhost:5173',
  //     'http://localhost:5174',
  //     'http://localhost:5555',
  //     'http://localhost:3000',
  //     'http://192.168.137.243:5173',
  //     'https://ton-frontend-react.mg',
  //     'https://one-factory.vercel.app/',
  //   ],
  //   methods: [
  //     'GET',
  //     'POST',
  //     'PUT',
  //     'PATCH',
  //     'DELETE',
  //     'OPTIONS',
  //   ],
  //   credentials: true,
  // });

  // VALIDATION
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
    }),
  );

  // SELECTION DES SESSIONS
  app.use((req: any, res: any, next: any) => {

    const isSecurityRoute =
      req.path.startsWith('/security-account') ||
      req.path.startsWith('/security-permission2h');

    if (isSecurityRoute) {
      return securitySessionMiddleware(req, res, next);
    }

    return userSessionMiddleware(req, res, next);
  });

  // VARIABLES EJS
  app.use((req: any, res: any, next: any) => {
    res.locals.user = req.session?.user ?? null;
    next();
  });

  // FILTER
  app.useGlobalFilters(new NotFoundFilter());

  // WEBSOCKET
  app.useWebSocketAdapter(new WsAdapter(app));

  const port = process.env.PORT ?? 4000;

  await app.listen(port, '0.0.0.0');

  console.log(`Server running at ${await app.getUrl()}`);
}

bootstrap();