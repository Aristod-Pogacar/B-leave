import { MiddlewareConsumer, Module, NestModule, RequestMethod } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EmployeeModule } from './employee/employee.module';
import { LeaveModule } from './leave/leave.module';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { Leave } from './leave/entities/leave.entity';
import { Employee } from './employee/entities/employee.entity';
import { UserModule } from './user/user.module';
import { AuthModule } from './auth/auth.module';
import { MailService } from './mail/mail.service';
import { AuthService } from './auth/auth.service';
import { JwtService } from '@nestjs/jwt';
import { User } from './user/entities/user.entity';
import { EmployeeService } from './employee/employee.service';
import { SessionLocalsMiddleware } from './session-locals/session-locals.middleware';
import { AcceptLanguageResolver, I18nJsonLoader, I18nModule, QueryResolver } from 'nestjs-i18n';
import { PuppeteerService } from './puppeteer/puppeteer.service';
import { PuppeteerController } from './puppeteer/puppeteer.controller';
import { PuppeteerModule } from './puppeteer/puppeteer.module';
import { CryptoService } from './crypto/crypto.service';
import { PuppeteerManagerService } from './puppeteer-manager/puppeteer-manager.service';
import { ApiLeaveModule } from './api/leave/leave.module';
import { ManagerAssignationModule } from './manager_assignation/manager_assignation.module';
import path from 'path';
import { ManagerAssignation } from './manager_assignation/entities/manager_assignation.entity';
import { Permission2hModule } from './permission2h/permission2h.module';
import { Permission2h } from './permission2h/entities/permission2h.entity';
import { MedicalServiceModule } from './medical_service/medical_service.module';
import { MedicalService } from './medical_service/entities/medical_service.entity';
import { MedicalServiceService } from './medical_service/medical_service.service';
import { SmiaOstieModule } from './smia_ostie/smia_ostie.module';
import { SmiaOstie } from './smia_ostie/entities/smia_ostie.entity';
import { TaskModule } from './task/task.module';
import { TaskService } from './task/task.service';
import { HistoryModule } from './history/history.module';
import { History } from './history/entities/history.entity';
import { HistoryService } from './history/history.service';
import { FingerprintGateway } from './fingerprint/fingerprint.gateway';
import { FortestGateway } from './fortest/fortest.gateway';
import { FingerprintService } from './fingerprint/fingerprint.service';
import { FingerprintModule } from './fingerprint/fingerprint.module';
import { Permission2hService } from './permission2h/permission2h.service';
import { SmiaOstieService } from './smia_ostie/smia_ostie.service';
import { EmployeeHistoryModule } from './employee-history/employee-history.module';
import { EmployeeHistory } from './employee-history/entities/employee-history.entity';
import { EmployeeHistoryService } from './employee-history/employee-history.service';
import { HolidayModule } from './holiday/holiday.module';
import { Holiday } from './holiday/entities/holiday.entity';
import { HolidayService } from './holiday/holiday.service';
import { NotificationModule } from './notification/notification.module';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { Notification } from './notification/entities/notification.entity';
import { NotificationService } from './notification/notification.service';
import { NotificationMiddleware } from './notification/notification.middleware';
import { WithdrawModule } from './withdraw/withdraw.module';
import { Withdraw } from './withdraw/entities/withdraw.entity';
import { CarriedForwardModule } from './carried-forward/carried-forward.module';
import { CarriedForward } from './carried-forward/entities/carried-forward.entity';
import { CarriedForwardService } from './carried-forward/carried-forward.service';
import { HttpModule } from '@nestjs/axios';
import { SecurityAccountModule } from './security-account/security-account.module';
import { SecurityAccount } from './security-account/entities/security-account.entity';

@Module({
  imports: [
    I18nModule.forRoot({
      fallbackLanguage: 'fr',
      loader: I18nJsonLoader,
      loaderOptions: {
        path: path.join(__dirname, '/i18n/'),
        // path: path.join(__dirname, '/i18n/'),
        watch: true,
      },
      resolvers: [
        { use: QueryResolver, options: ['lang'] },
        AcceptLanguageResolver,
      ],
    }),
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    EventEmitterModule.forRoot(),
    // TypeOrmModule.forRootAsync({
    //   inject: [ConfigService],
    //   useFactory: (config: ConfigService) => ({
    //     type: config.get<'mysql' | 'postgres'>('DATABASE_TYPE'),
    //     url: config.get<string>('MYSQL_URL'),
    //     entities: [
    //       Leave,
    //       Employee,
    //       User,
    //       ManagerAssignation,
    //       Permission2h,
    //       MedicalService,
    //       SmiaOstie,
    //       History,
    //       EmployeeHistory,
    //       Holiday,
    //       Notification,
    //       Withdraw,
    //       CarriedForward
    //     ],
    //     synchronize: true,
    //   }),
    // }),
    HttpModule,
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'mssql',
        host: config.get<string>('DATABASE_HOST'),
        port: Number(config.get<string>('DATABASE_PORT')),
        username: config.get<string>('DATABASE_USER'),
        password: config.get<string>('DATABASE_PASSWORD'),
        database: config.get<string>('DATABASE_NAME'),

        entities: [
          Leave,
          Employee,
          User,
          ManagerAssignation,
          Permission2h,
          MedicalService,
          SmiaOstie,
          History,
          EmployeeHistory,
          Holiday,
          Notification,
          Withdraw,
          CarriedForward,
          SecurityAccount
        ],

        synchronize: true,

        // logging: ['query', 'error', 'schema'],

        // Timeout en millisecondes
        connectionTimeout: 60000, // 60 secondes pour se connecter
        requestTimeout: 120000,   // 120 secondes pour exécuter une requête

        options: {
          encrypt: false,
          trustServerCertificate: true,
        },
      }),
    }),    // TypeOrmModule.forRoot({
    //   type: 'sqlite',
    //   database: 'database.sqlite',
    //   entities: [__dirname + '/**/*.entity{.ts,.js}'],
    //   synchronize: true,
    // }),
    EmployeeModule,
    LeaveModule,
    UserModule,
    AuthModule,
    PuppeteerModule,
    ApiLeaveModule,
    ManagerAssignationModule,
    Permission2hModule,
    MedicalServiceModule,
    SmiaOstieModule,
    TaskModule,
    HistoryModule,
    FingerprintModule,
    EmployeeHistoryModule,
    HolidayModule,
    NotificationModule,
    WithdrawModule,
    CarriedForwardModule,
    SecurityAccountModule,
  ],
  controllers: [AppController, PuppeteerController],
  providers: [
    AppService,
    MailService,
    AuthService,
    JwtService,
    EmployeeService,
    PuppeteerService,
    CryptoService,
    PuppeteerManagerService,
    TaskService,
    HistoryService,
    FingerprintGateway,
    FortestGateway,
    FingerprintService,
    Permission2hService,
    SmiaOstieService,
    EmployeeHistoryService,
    CarriedForwardService
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(SessionLocalsMiddleware, NotificationMiddleware)
      .exclude(
        {
          path: 'security-account',
          method: RequestMethod.ALL,
        },
        {
          path: 'security-account/*',
          method: RequestMethod.ALL,
        },
        {
          path: 'security-permission2h',
          method: RequestMethod.ALL,
        },
        {
          path: 'security-permission2h/*',
          method: RequestMethod.ALL,
        },
      )
      .forRoutes('*');
  }
}
