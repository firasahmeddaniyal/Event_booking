export type Role = 'USER' | 'ADMIN';

export interface UserEntity {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  role: Role;
  createdAt: Date;
  updatedAt: Date;
}

export type PublicUser = Omit<UserEntity, 'passwordHash'>;

export function toPublicUser(user: UserEntity): PublicUser {
  const { passwordHash: _omitted, ...publicUser } = user;
  return publicUser;
}
