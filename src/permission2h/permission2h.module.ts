import { Module } from '@nestjs/common';
import { Permission2hService } from './permission2h.service';
import { Permission2hController } from './permission2h.controller';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Permission2h } from './entities/permission2h.entity';
import { Employee } from '../employee/entities/employee.entity';
// import { Payroll } from 'src/payroll/entities/payroll.entity';
// import { PayrollService } from 'src/payroll/payroll.service';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { User } from '../user/entities/user.entity';
import { UserService } from '../user/user.service';
import { JwtService } from '@nestjs/jwt';
import { MailerModule } from '@nestjs-modules/mailer';
import { History } from '../history/entities/history.entity';
import { HistoryService } from '../history/history.service';
import { EmployeeService } from '../employee/employee.service';
import { EmployeeHistoryService } from '../employee-history/employee-history.service';
import { CryptoService } from '../crypto/crypto.service';
import { HolidayService } from '../holiday/holiday.service';
import { MailService } from '../mail/mail.service';
import { EmployeeHistory } from '../employee-history/entities/employee-history.entity';
import { Holiday } from '../holiday/entities/holiday.entity';
import { Leave } from '../leave/entities/leave.entity';
import { LeaveService } from '../leave/leave.service';
import { SmiaOstieService } from '../smia_ostie/smia_ostie.service';
import { SmiaOstie } from '../smia_ostie/entities/smia_ostie.entity';
import { CarriedForward } from '../carried-forward/entities/carried-forward.entity';
import { CarriedForwardService } from '../carried-forward/carried-forward.service';
import { HttpModule } from '@nestjs/axios';
import { SecurityAccount } from 'src/security-account/entities/security-account.entity';
import { SecurityPermission2hController } from './security-permission2h.controller';
import { SecurityPermission2hService } from './security-permission2h.service';
import { SecurityAuthGuard } from 'src/security-auth/security-auth.guard';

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
    HttpModule,
    TypeOrmModule.forFeature([
      Permission2h,
      Employee,
      EmployeeHistory,
      Holiday,
      Leave,
      History,
      User,
      SmiaOstie,
      CarriedForward,
      SecurityAccount
    ]),
  ],
  controllers: [
    Permission2hController,
    SecurityPermission2hController
  ],
  providers: [
    Permission2hService,
    HistoryService,
    UserService,
    JwtService,
    EmployeeService,
    EmployeeHistoryService,
    CryptoService,
    HolidayService,
    LeaveService,
    SmiaOstieService,
    CarriedForwardService,
    SecurityPermission2hService,
    SecurityAuthGuard
    // MailService,
  ],
  exports: [
    Permission2hService,
    HistoryService,
    UserService,
    JwtService,
    EmployeeService,
    EmployeeHistoryService,
    CryptoService,
    HolidayService,
    LeaveService,
    SmiaOstieService,
    CarriedForwardService
    // MailService,
  ],
})
export class Permission2hModule { }
