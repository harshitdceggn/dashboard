import argon2 from 'argon2';
import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { prisma } from '../../lib/prisma.js';
import type { AuthUser, UserRole } from '@payflow/shared';

export class AuthError extends Error {
  constructor(message = 'Invalid email or password') {
    super(message);
    this.name = 'AuthError';
  }
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function toAuthUser(u: { id: string; email: string; name: string; role: string }): AuthUser {
  return { id: u.id, email: u.email, name: u.name, role: u.role as UserRole };
}

export async function verifyCredentials(email: string, password: string) {
  const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
  if (!user) throw new AuthError();

  const valid = await argon2.verify(user.passwordHash, password);
  if (!valid) throw new AuthError();

  return user;
}

export async function issueTokens(app: FastifyInstance, userId: string, role: string) {
  const accessToken = app.jwt.sign({ sub: userId, role }, { expiresIn: process.env.JWT_ACCESS_TTL ?? '15m' });

  // Refresh tokens are opaque random strings, stored only as a hash - so a
  // DB leak doesn't hand out usable refresh tokens (same principle as
  // password hashing).
  const rawRefreshToken = crypto.randomBytes(48).toString('hex');
  const tokenHash = hashToken(rawRefreshToken);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  await prisma.refreshToken.create({
    data: { userId, tokenHash, expiresAt },
  });

  return { accessToken, refreshToken: rawRefreshToken, expiresIn: 15 * 60 };
}

export async function rotateRefreshToken(app: FastifyInstance, rawToken: string) {
  const tokenHash = hashToken(rawToken);
  const stored = await prisma.refreshToken.findUnique({ where: { tokenHash }, include: { user: true } });

  if (!stored || stored.revokedAt || stored.expiresAt < new Date()) {
    throw new AuthError('Refresh token invalid or expired');
  }

  // Rotate: revoke the used token, issue a new pair. Prevents replay if a
  // refresh token is ever intercepted.
  await prisma.refreshToken.update({ where: { id: stored.id }, data: { revokedAt: new Date() } });

  const tokens = await issueTokens(app, stored.userId, stored.user.role);
  return { ...tokens, user: toAuthUser(stored.user) };
}

export async function revokeRefreshToken(rawToken: string) {
  const tokenHash = hashToken(rawToken);
  await prisma.refreshToken.updateMany({
    where: { tokenHash, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export { toAuthUser };
