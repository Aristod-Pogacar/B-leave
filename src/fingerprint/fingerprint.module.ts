import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FingerprintGateway } from './fingerprint.gateway';
import { FingerprintService } from './fingerprint.service';
import { Employee } from '../employee/entities/employee.entity';
import { EmployeeService } from 'src/employee/employee.service';
import { EmployeeHistoryService } from 'src/employee-history/employee-history.service';
import { EmployeeHistory } from 'src/employee-history/entities/employee-history.entity';
import { Leave } from 'src/leave/entities/leave.entity';
import { LeaveService } from 'src/leave/leave.service';
import { User } from 'src/user/entities/user.entity';
import { UserService } from 'src/user/user.service';
import { CarriedForward } from 'src/carried-forward/entities/carried-forward.entity';
import { CarriedForwardService } from 'src/carried-forward/carried-forward.service';
import { CryptoService } from 'src/crypto/crypto.service';
import { HolidayService } from 'src/holiday/holiday.service';
import { Holiday } from 'src/holiday/entities/holiday.entity';
import { HistoryService } from 'src/history/history.service';
import { History } from 'src/history/entities/history.entity';
import { Permission2h } from 'src/permission2h/entities/permission2h.entity';
import { Permission2hService } from 'src/permission2h/permission2h.service';
import { SmiaOstieService } from 'src/smia_ostie/smia_ostie.service';
import { SmiaOstie } from 'src/smia_ostie/entities/smia_ostie.entity';
import { JwtService } from '@nestjs/jwt';
import { HttpModule } from '@nestjs/axios';

@Module({
    imports: [
        TypeOrmModule.forFeature(
            [
                Employee,
                EmployeeHistory,
                Leave,
                User,
                CarriedForward,
                Holiday,
                History,
                Permission2h,
                SmiaOstie
            ]
        ),
        HttpModule
    ],
    providers: [
        FingerprintGateway,
        FingerprintService,
        EmployeeService,
        EmployeeHistoryService,
        LeaveService,
        UserService,
        CarriedForwardService,
        CryptoService,
        HolidayService,
        HistoryService,
        Permission2hService,
        SmiaOstieService,
        JwtService
    ],
})
export class FingerprintModule { }