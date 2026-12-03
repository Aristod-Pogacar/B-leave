import { Injectable } from '@nestjs/common';
import { Employee } from '../employee/entities/employee.entity';
import { EmployeeService } from '../employee/employee.service';

@Injectable()
export class FingerprintService {
    constructor(
        private readonly employeeService: EmployeeService
    ) { }

    async findById(id: string): Promise<Employee | null> {
        const employee = await this.employeeService.findOne(id)
        return employee
    }

    async findByMatricule(matricule: string): Promise<Employee | null> {
        const employee = await this.employeeService.findOneActiveByMatricule(matricule)
        return employee;
    }

    async findByFingerprintId(fingerprintId: number): Promise<Employee | null> {
        const employee = await this.employeeService.findOneByFingerprint(fingerprintId)
        return employee;
    }

    // Prochain slot libre (1-162) en tenant compte des slots déjà en DB
    async getNextFreeSlot(): Promise<number> {
        const used = await this.employeeService.getNextFreeSlot();
        const usedSlots = new Set(used.map(e => e.fingerprintId));
        for (let i = 1; i <= 162; i++) {
            if (!usedSlots.has(i)) return i;
        }
        throw new Error('Plus de slots disponibles dans le capteur');
    }

    async saveFingerprintId(
        matricule: string,
        fingerprintId: number,
        deviceId: string,
    ): Promise<Employee | null> {
        const employee = await this.employeeService.findOneByMatricule(matricule);
        if (!employee) return null;
        employee.fingerprintId = fingerprintId;
        employee.deviceId = deviceId;
        return this.employeeService.save(employee);
    }

    async clearFingerprintId(matricule: string): Promise<Employee | null> {
        const employee = await this.employeeService.findOneByMatricule(matricule);
        if (!employee) return null;
        employee.fingerprintId = null;
        employee.deviceId = null;
        return this.employeeService.save(employee);
    }
}