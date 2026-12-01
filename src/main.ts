import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { NotFoundFilter } from './not-found.filter';
import { NestExpressApplication } from '@nestjs/platform-express';
import session from 'express-session';
import { join } from 'path';
import { ValidationPipe } from '@nestjs/common';
import { WsAdapter } from '@nestjs/platform-ws';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  app.set('trust proxy', 1);

  app.setBaseViewsDir(join(__dirname, '..', 'views'));
  app.setViewEngine('ejs');
  app.useStaticAssets(join(__dirname, '..', 'public'));

  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
    }),
  );

  app.use(
    session({
      secret: process.env.SESSION_SECRET!,
      resave: false,
      saveUninitialized: false,
      rolling: true,
      cookie: {
        maxAge: 5 * 60 * 1000,
        httpOnly: true,
        // secure: process.env.NODE_ENV === 'production',
        // secure: true,
        secure: false,
        sameSite: 'lax',
      },
    }),
  );

  // app.use((req, res, next) => {
  //   res.status(404).render('404');
  //   next();
  // });
  app.useGlobalFilters(new NotFoundFilter());
  app.useWebSocketAdapter(new WsAdapter(app));
  app.use((req: any, res: any, next: any) => {
    if (res.locals.user) {
      res.locals.user = req.session.user;
    }
    next();
  });
  app.enableCors({
    // origin: [
    //   "http://localhost:8081",
    //   "http://localhost:19006",
    //   "tauri://localhost",
    //   "http://tauri.localhost"
    // ],
    origin: '*',
    methods: [
      "GET",
      "POST",
      "PUT",
      "PATCH",
      "DELETE",
      "OPTIONS"
    ],
    credentials: true,
  });
  const port = process.env.PORT ?? 4000;
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
    }),
  );
  await app.listen(port, '0.0.0.0');

  console.log(`Server running at ${await app.getUrl()}`);
}
bootstrap();

