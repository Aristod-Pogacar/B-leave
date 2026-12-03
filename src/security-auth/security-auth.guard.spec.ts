import { SecurityAuthGuard } from './security-auth.guard';

describe('SecurityAuthGuard', () => {
  it('should be defined', () => {
    expect(new SecurityAuthGuard()).toBeDefined();
  });
});
