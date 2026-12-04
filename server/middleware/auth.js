import jwt from 'jsonwebtoken';
import { query } from '../db/index.js';
import { logAudit } from './audit.js';

export const JWT_SECRET = process.env.JWT_SECRET || 'CHANGE_THIS_IN_ENVIRONMENT';

async function restoreExpiredSuspension(userId) {
  const expiredUser = await query.get(
    `SELECT id, name, suspended_until
     FROM users
     WHERE id = ?
       AND status = 'SUSPENDED'
       AND suspended_until IS NOT NULL
       AND suspended_until <= NOW()`,
    userId
  );

  if (!expiredUser) return;

  const result = await query.run(
    `UPDATE users
     SET status = 'ACTIVE',
         suspended_until = NULL,
         restriction_reason = NULL,
         restricted_by = NULL
     WHERE id = ?
       AND status = 'SUSPENDED'
       AND suspended_until IS NOT NULL
       AND suspended_until <= NOW()`,
    userId
  );

  if (result.affectedRows === 1) {
    await logAudit(
      null,
      'AUTO_EXPIRE_SUSPENSION',
      'USER',
      expiredUser.id,
      {
        userName: expiredUser.name,
        previousStatus: 'SUSPENDED',
        newStatus: 'ACTIVE',
        expiredAt: expiredUser.suspended_until,
        reason: 'Temporary suspension expired automatically.'
      }
    );
  }
}

export async function verifyToken(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader?.startsWith('Bearer ')) {
    return res.status(401).json({
      error: 'Authentication required. Missing or invalid Bearer token.'
    });
  }

  try {
    const decoded = jwt.verify(authHeader.split(' ')[1], JWT_SECRET);

    await restoreExpiredSuspension(decoded.id);

    const user = await query.get(
      `SELECT id, name, email, student_id, role, department, batch,
        avatar_url, cover_url, bio, phone, location, website,
        linkedin_url, github_url, profile_visibility,
        show_email, show_student_id, knowledge_points,
        status, created_at
       FROM users WHERE id = ?`,
      decoded.id
    );

    if (!user) {
      return res.status(401).json({ error: 'User no longer exists.' });
    }

    if (user.status === 'BANNED') {
      return res.status(403).json({
        error: 'Your account has been permanently banned. Please contact the administrator.'
      });
    }

    if (user.status === 'SUSPENDED') {
      return res.status(403).json({
        error: 'Your account is suspended. Please contact the administrator.'
      });
    }

    req.user = user;
    next();
  } catch (err) {
    if (['JsonWebTokenError', 'TokenExpiredError'].includes(err.name)) {
      return res.status(401).json({
        error: 'Invalid or expired session token.'
      });
    }
    next(err);
  }
}

export async function optionalAuth(req, res, next) {
  const authHeader = req.headers.authorization;

  if (authHeader?.startsWith('Bearer ')) {
    try {
      const decoded = jwt.verify(authHeader.split(' ')[1], JWT_SECRET);

      await restoreExpiredSuspension(decoded.id);

      const user = await query.get(
        'SELECT id, name, email, role, status FROM users WHERE id = ?',
        decoded.id
      );

      if (user?.status === 'ACTIVE') req.user = user;
    } catch (err) {
      if (!['JsonWebTokenError', 'TokenExpiredError'].includes(err.name)) {
        return next(err);
      }
    }
  }

  next();
}

export function requireRole(allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: `Access denied. Requires one of [${allowedRoles.join(', ')}] privileges. Your role is ${req.user.role}.`
      });
    }

    next();
  };
}
