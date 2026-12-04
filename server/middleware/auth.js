import jwt from 'jsonwebtoken';
import { query } from '../db/index.js';

export const JWT_SECRET = process.env.JWT_SECRET || 'CHANGE_THIS_IN_ENVIRONMENT';

// Automatically restore only expired temporary suspensions.
// Permanent BANNED accounts are never affected.
async function restoreExpiredSuspension(userId) {
  await query.run(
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

    // Restore an expired temporary suspension before checking account status.
    await restoreExpiredSuspension(decoded.id);

    const user = await query.get(
      `SELECT
        id, name, email, student_id, role, department, batch,
        avatar_url, cover_url, bio, phone, location, website,
        linkedin_url, github_url, profile_visibility,
        show_email, show_student_id, knowledge_points,
        status, created_at
       FROM users
       WHERE id = ?`,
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
    if (
      err.name === 'JsonWebTokenError' ||
      err.name === 'TokenExpiredError'
    ) {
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

      if (user?.status === 'ACTIVE') {
        req.user = user;
      }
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
