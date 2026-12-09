import jwt from 'jsonwebtoken';
import type { RequestHandler } from 'express';

export const requireAdmin: RequestHandler = (req, res, next) => {
  const token = req.cookies?.adminToken || req.headers.authorization?.replace(/^Bearer\s+/i, '');
  if (!token) return res.status(401).json({ error: 'Admin authentication required' });
  try {
    req.admin = jwt.verify(token, process.env.JWT_SECRET || 'development-secret', {
      issuer: 'success-africa',
      audience: 'admin'
    });
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired session' });
  }
};
