import type { Request, Response, NextFunction } from 'express';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { INITIAL_ADMIN_EMAIL, verifySessionToken } from '../lib/auth-utils.ts';
import { db } from '../db/index.ts';
import { users } from '../db/schema.ts';

export interface AuthenticatedUser {
  id: number;
  uid: string;
  email: string;
  role: 'farmer' | 'consumer' | 'admin';
  fullName: string;
  mobileNumber: string;
  isActive: boolean;
}

export interface AuthRequest extends Request {
  authUser?: AuthenticatedUser;
}

async function resolveUserFromToken(token: string): Promise<AuthenticatedUser | null> {
  // 1. Check server-signed RaithaConnect session token
  if (token.startsWith('rc.')) {
    const session = verifySessionToken(token);
    if (!session) return null;
    const rows = await db.select().from(users).where(eq(users.id, session.userId)).limit(1);
    const u = rows[0];
    if (!u || !u.isActive) return null;
    return {
      id: u.id,
      uid: u.uid,
      email: u.email,
      role: u.role as AuthenticatedUser['role'],
      fullName: u.fullName,
      mobileNumber: u.mobileNumber,
      isActive: u.isActive,
    };
  }

  // 2. Verify Firebase ID Token (Google Sign-In)
  const decoded = await adminAuth.verifyIdToken(token);
  const email = (decoded.email || '').toLowerCase();
  const isInitialAdmin = email === INITIAL_ADMIN_EMAIL.toLowerCase();

  const existing = await db.select().from(users).where(eq(users.uid, decoded.uid)).limit(1);
  if (existing[0]) {
    const u = existing[0];
    if (!u.isActive) return null;
    return {
      id: u.id,
      uid: u.uid,
      email: u.email,
      role: u.role as AuthenticatedUser['role'],
      fullName: u.fullName,
      mobileNumber: u.mobileNumber,
      isActive: u.isActive,
    };
  }

  // Upsert Firebase user safely on first authenticated request
  const inserted = await db
    .insert(users)
    .values({
      uid: decoded.uid,
      email: email || `${decoded.uid}@firebase.local`,
      role: isInitialAdmin ? 'admin' : 'consumer',
      fullName: decoded.name || (email ? email.split('@')[0] : 'RaithaConnect User'),
      mobileNumber: '',
      isActive: true,
    })
    .onConflictDoUpdate({
      target: users.uid,
      set: {
        email: email || `${decoded.uid}@firebase.local`,
      },
    })
    .returning();

  const u = inserted[0];
  if (!u || !u.isActive) return null;
  return {
    id: u.id,
    uid: u.uid,
    email: u.email,
    role: u.role as AuthenticatedUser['role'],
    fullName: u.fullName,
    mobileNumber: u.mobileNumber,
    isActive: u.isActive,
  };
}

export const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Missing Bearer token' });
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return res.status(401).json({ error: 'Unauthorized: Empty token' });
  }
  try {
    const authUser = await resolveUserFromToken(token);
    if (!authUser) {
      return res.status(401).json({ error: 'Unauthorized: Invalid or inactive session' });
    }
    req.authUser = authUser;
    next();
  } catch (err) {
    console.error('Auth verification error:', err);
    return res.status(401).json({ error: 'Unauthorized: Invalid authentication token' });
  }
};

export const optionalAuth = async (req: AuthRequest, _res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    if (token) {
      try {
        const authUser = await resolveUserFromToken(token);
        if (authUser) req.authUser = authUser;
      } catch {
        // Ignore invalid optional auth header
      }
    }
  }
  next();
};

export function requireRole(...roles: Array<'farmer' | 'consumer' | 'admin'>) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.authUser) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    if (!roles.includes(req.authUser.role)) {
      return res.status(403).json({ error: `Forbidden: Requires ${roles.join(' or ')} role` });
    }
    next();
  };
}
