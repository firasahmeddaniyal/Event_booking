import { Prisma, type PrismaClient, type User as PrismaUser } from '@prisma/client';
import { ConflictError } from '../domain/errors.js';
import type { CreateUserInput, UserRepository } from '../domain/ports.js';
import type { Role, UserEntity } from '../domain/types.js';

function mapUser(record: PrismaUser): UserEntity {
  return {
    id: record.id,
    email: record.email,
    name: record.name,
    passwordHash: record.passwordHash,
    role: record.role as Role,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

export class PrismaUserRepository implements UserRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findByEmail(email: string): Promise<UserEntity | null> {
    const record = await this.prisma.user.findUnique({ where: { email } });
    return record ? mapUser(record) : null;
  }

  async findById(id: string): Promise<UserEntity | null> {
    const record = await this.prisma.user.findUnique({ where: { id } });
    return record ? mapUser(record) : null;
  }

  async create(data: CreateUserInput): Promise<UserEntity> {
    try {
      const record = await this.prisma.user.create({ data });
      return mapUser(record);
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictError('Email is already registered');
      }
      throw err;
    }
  }
}
