import { Request, Response, NextFunction } from 'express';
import { getSupabaseAdmin } from '../lib/supabase.js';

export type UserRole = 'customer' | 'driver' | 'admin';

export interface AuthUser {
  id: string;
  email?: string;
  phone?: string;
  role: UserRole;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthUser;
}

const extractBearerToken = (req: Request): string | null => {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice(7).trim() || null;
};

/**
 * Attaches req.user if a valid Supabase JWT is present, without blocking anonymous requests.
 */
export const optionalAuth = async (
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> => {
  const token = extractBearerToken(req);
  const db = getSupabaseAdmin();
  if (!token || !db) {
    next();
    return;
  }

  try {
    const { data, error } = await db.auth.getUser(token);
    if (error || !data?.user) {
      next();
      return;
    }

    const { data: profile } = await db
      .from('profiles')
      .select('role, phone')
      .eq('id', data.user.id)
      .maybeSingle();

    const role = (profile?.role as UserRole) || 'customer';

    req.user = {
      id: data.user.id,
      email: data.user.email,
      phone: profile?.phone || data.user.phone,
      role,
    };
  } catch (err) {
    console.warn('optionalAuth warning:', err);
  }

  next();
};

/**
 * Requires a valid authenticated Supabase user.
 */
export const requireAuth = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const db = getSupabaseAdmin();
  if (!db) {
    res.status(503).json({
      success: false,
      message: 'Authentication service is not configured on the server.',
    });
    return;
  }

  await optionalAuth(req, res, () => {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: 'Authentication required. Please sign in to continue.',
      });
      return;
    }
    next();
  });
};

/**
 * Restricts access to specific user roles.
 */
export const requireRole = (...allowedRoles: UserRole[]) => {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: 'Authentication required.',
      });
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({
        success: false,
        message: 'You do not have permission to perform this action.',
      });
      return;
    }

    next();
  };
};
