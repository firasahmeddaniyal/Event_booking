import { describe, expect, it } from 'vitest';
import { AuthService } from '../../src/services/authService.js';
import { ConflictError, UnauthorizedError } from '../../src/domain/errors.js';
import { FakePasswordHasher, FakeTokenService, FakeUserRepository } from '../helpers/fakes.js';

function makeAuthService() {
  const userRepo = new FakeUserRepository();
  const hasher = new FakePasswordHasher();
  const tokenService = new FakeTokenService();
  const service = new AuthService(userRepo, hasher, tokenService);
  return { service, userRepo };
}

describe('AuthService (unit)', () => {
  it('registers a new user with normalized email, USER role, hashed password, and strips passwordHash', async () => {
    const { service, userRepo } = makeAuthService();

    const result = await service.register({
      name: '  Alice Mercer  ',
      email: '  Alice@Example.COM ',
      password: 'Password123!',
    });

    expect(result.token).toBeTruthy();
    expect(result.user.email).toBe('alice@example.com');
    expect(result.user.name).toBe('Alice Mercer');
    expect(result.user.role).toBe('USER');
    expect('passwordHash' in result.user).toBe(false);

    const stored = await userRepo.findByEmail('alice@example.com');
    expect(stored?.passwordHash).toBe('hashed:Password123!');
  });

  it('rejects duplicate registration even when email casing differs', async () => {
    const { service } = makeAuthService();

    await service.register({
      name: 'Alice',
      email: 'alice@example.com',
      password: 'Password123!',
    });

    await expect(
      service.register({
        name: 'Alice Two',
        email: 'ALICE@EXAMPLE.COM',
        password: 'Password123!',
      }),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it('logs in a valid user and returns JWT and safe user object', async () => {
    const { service } = makeAuthService();
    await service.register({
      name: 'Bob',
      email: 'bob@example.com',
      password: 'SecretPassword1!',
    });

    const result = await service.login({
      email: ' BOB@example.com ',
      password: 'SecretPassword1!',
    });

    expect(result.token).toBeTruthy();
    expect(result.user.email).toBe('bob@example.com');
    expect('passwordHash' in result.user).toBe(false);
  });

  it('rejects login with unknown email or wrong password', async () => {
    const { service } = makeAuthService();
    await service.register({
      name: 'Bob',
      email: 'bob@example.com',
      password: 'SecretPassword1!',
    });

    await expect(
      service.login({ email: 'missing@example.com', password: 'SecretPassword1!' }),
    ).rejects.toBeInstanceOf(UnauthorizedError);

    await expect(
      service.login({ email: 'bob@example.com', password: 'WrongPassword!' }),
    ).rejects.toBeInstanceOf(UnauthorizedError);
  });
});
