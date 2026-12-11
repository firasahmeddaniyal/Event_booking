import { ConflictError, UnauthorizedError } from '../domain/errors.js';
import type { PasswordHasher, TokenService, UserRepository } from '../domain/ports.js';
import { toPublicUser, type PublicUser, type UserEntity } from '../domain/types.js';

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface AuthResult {
  token: string;
  user: PublicUser;
}

/**
 * Handles user registration, credential verification, and JWT issuance.
 */
export class AuthService {
  constructor(
    private readonly userRepo: UserRepository,
    private readonly passwordHasher: PasswordHasher,
    private readonly tokenService: TokenService,
  ) {}

  /**
   * Registers a new standard USER account; self-assigned roles are never permitted.
   */
  async register(input: RegisterInput): Promise<AuthResult> {
    const email = input.email.trim().toLowerCase();
    const name = input.name.trim();

    const existing = await this.userRepo.findByEmail(email);
    if (existing) {
      throw new ConflictError('Email is already registered');
    }

    const passwordHash = await this.passwordHasher.hash(input.password);
    const created = await this.userRepo.create({
      email,
      name,
      passwordHash,
      role: 'USER',
    });

    return this.issueAuthResult(created);
  }

  /**
   * Verifies email and password and issues an access token.
   */
  async login(input: LoginInput): Promise<AuthResult> {
    const email = input.email.trim().toLowerCase();
    const user = await this.userRepo.findByEmail(email);
    if (!user) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const valid = await this.passwordHasher.compare(input.password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedError('Invalid email or password');
    }

    return this.issueAuthResult(user);
  }

  /**
   * Returns the sanitized profile for an authenticated user ID.
   */
  async getCurrentUser(userId: string): Promise<PublicUser> {
    const user = await this.userRepo.findById(userId);
    if (!user) {
      throw new UnauthorizedError('Authenticated user no longer exists');
    }
    return toPublicUser(user);
  }

  private issueAuthResult(user: UserEntity): AuthResult {
    const token = this.tokenService.sign({
      sub: user.id,
      email: user.email,
      role: user.role,
    });
    return { token, user: toPublicUser(user) };
  }
}
