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

export const requireUsher: RequestHandler = (req, res, next) => {
  const token = req.cookies?.usherToken;
  if (!token) return res.status(401).json({ error: 'Usher authentication required' });
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET || 'development-secret', {
      issuer: 'success-africa',
      audience: 'usher'
    });
    const role = typeof payload === 'object' && payload && 'role' in payload
      ? String(payload.role)
      : '';
    if (role !== 'USHER') return res.status(403).json({ error: 'Usher access required' });
    req.admin = payload;
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired usher session' });
  }
};

export const requireRoles = (...roles: string[]): RequestHandler => (req, res, next) => {
  const payload = req.admin;
  const role = typeof payload === 'object' && payload && 'role' in payload
    ? String(payload.role)
    : '';
  if (!role || !roles.includes(role)) {
    return res.status(403).json({ error: 'Your role does not have access to this action' });
  }
  next();
};
