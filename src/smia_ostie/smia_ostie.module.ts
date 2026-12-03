import { Module } from '@nestjs/common';
import { SmiaOstieService } from './smia_ostie.service';
import { SmiaOstieController } from './smia_ostie.controller';
import { Employee } from '../employee/entities/employee.entity';
import { SmiaOstie } from './entities/smia_ostie.entity';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MailerModule } from '@nestjs-modules/mailer';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { History } from '../history/entities/history.entity';
import { HistoryService } from '../history/history.service';
import { EmployeeService } from 'src/employee/employee.service';
import { Leave } from 'src/leave/entities/leave.entity';
import { User } from 'src/user/entities/user.entity';
import { CarriedForward } from 'src/carried-forward/entities/carried-forward.entity';
import { Holiday } from 'src/holiday/entities/holiday.entity';
import { EmployeeHistory } from 'src/employee-history/entities/employee-history.entity';
import { Permission2h } from 'src/permission2h/entities/permission2h.entity';
import { FingerprintGateway } from 'src/fingerprint/fingerprint.gateway';
import { FingerprintService } from 'src/fingerprint/fingerprint.service';
import { EmployeeHistoryService } from 'src/employee-history/employee-history.service';
import { LeaveService } from 'src/leave/leave.service';
import { UserService } from 'src/user/user.service';
import { CarriedForwardService } from 'src/carried-forward/carried-forward.service';
import { CryptoService } from 'src/crypto/crypto.service';
import { HolidayService } from 'src/holiday/holiday.service';
import { Permission2hService } from 'src/permission2h/permission2h.service';
import { JwtService } from '@nestjs/jwt';
import { HttpModule } from '@nestjs/axios';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true, // Makes ConfigService available everywhere
    }),
    MailerModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        transport: {
          host: "smtp.office365.com", // e.g., Gmail, Mailtrap
          port: 587,
          secure: false,
          auth: {
            user: configService.get<string>('EMAIL_ADRESS'),
            pass: configService.get<string>('EMAIL_PASSWORD'),
          },
        },
        defaults: {
          from: `"No Reply" <${configService.get<string>('EMAIL_ADRESS')}>`,
        },
      }),
    }),
    TypeOrmModule.forFeature([
      SmiaOstie,
      Employee,
      History,
      EmployeeHistory,
      Leave,
      User,
      CarriedForward,
      Holiday,
      Permission2h
    ]),
    HttpModule
  ],
  controllers: [SmiaOstieController],
  providers: [
    SmiaOstieService,
    HistoryService,
    EmployeeService,
    FingerprintGateway,
    FingerprintService,
    EmployeeHistoryService,
    LeaveService,
    UserService,
    CarriedForwardService,
    CryptoService,
    HolidayService,
    Permission2hService,
    JwtService
  ],
  exports: [
    SmiaOstieService,
    HistoryService,
    EmployeeService,
    FingerprintGateway,
    FingerprintService,
    EmployeeHistoryService,
    LeaveService,
    UserService,
    CarriedForwardService,
    CryptoService,
    HolidayService,
    Permission2hService,
    JwtService
  ],
})
export class SmiaOstieModule { }
