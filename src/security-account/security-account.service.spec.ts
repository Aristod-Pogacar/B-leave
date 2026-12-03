import { Test, TestingModule } from '@nestjs/testing';
import { SecurityAccountService } from './security-account.service';

describe('SecurityAccountService', () => {
  let service: SecurityAccountService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [SecurityAccountService],
    }).compile();

    service = module.get<SecurityAccountService>(SecurityAccountService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
