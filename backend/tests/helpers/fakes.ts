import { randomUUID } from 'node:crypto';
import type {
  CreateUserInput,
  PasswordHasher,
  TokenPayload,
  TokenService,
  UserRepository,
} from '../../src/domain/ports.js';
import type { UserEntity } from '../../src/domain/types.js';

export class FakeUserRepository implements UserRepository {
  public users: UserEntity[] = [];

  async findByEmail(email: string): Promise<UserEntity | null> {
    return this.users.find((u) => u.email === email) ?? null;
  }

  async findById(id: string): Promise<UserEntity | null> {
    return this.users.find((u) => u.id === id) ?? null;
  }

  async create(data: CreateUserInput): Promise<UserEntity> {
    const now = new Date();
    const user: UserEntity = {
      id: randomUUID(),
      email: data.email,
      name: data.name,
      passwordHash: data.passwordHash,
      role: data.role,
      createdAt: now,
      updatedAt: now,
    };
    this.users.push(user);
    return user;
  }
}

export class FakePasswordHasher implements PasswordHasher {
  async hash(plain: string): Promise<string> {
    return `hashed:${plain}`;
  }

  async compare(plain: string, hash: string): Promise<boolean> {
    return hash === `hashed:${plain}`;
  }
}

export class FakeTokenService implements TokenService {
  sign(payload: TokenPayload): string {
    return JSON.stringify(payload);
  }

  verify(token: string): TokenPayload {
    return JSON.parse(token) as TokenPayload;
  }
}
