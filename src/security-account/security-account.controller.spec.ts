import { Test, TestingModule } from '@nestjs/testing';
import { SecurityAccountController } from './security-account.controller';
import { SecurityAccountService } from './security-account.service';

describe('SecurityAccountController', () => {
  let controller: SecurityAccountController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [SecurityAccountController],
      providers: [SecurityAccountService],
    }).compile();

    controller = module.get<SecurityAccountController>(SecurityAccountController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
