import jwt from 'jsonwebtoken';
import env from '../config/env.js';
import User from '../models/User.js';
import { unauthorized, forbidden } from '../utils/http.js';
import { remember } from '../utils/cache.js';

export const COOKIE_NAME = 'dc_token';

export function signToken(userId, tokenVersion) {
  return jwt.sign({ sub: String(userId), tv: tokenVersion }, env.jwtSecret, { expiresIn: '30d' });
}

export function setAuthCookie(res, token, remember) {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    secure: env.isProd || env.cookieSameSite === 'none',
    sameSite: env.cookieSameSite,
    path: '/',
    // without "remember me" it becomes a session cookie and dies with the browser
    ...(remember ? { maxAge: 30 * 24 * 60 * 60 * 1000 } : {}),
  });
}

export function clearAuthCookie(res) {
  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    secure: env.isProd || env.cookieSameSite === 'none',
    sameSite: env.cookieSameSite,
    path: '/',
  });
}

async function readUser(req) {
  const token = req.cookies?.[COOKIE_NAME];
  if (!token) return null;
  try {
    const payload = jwt.verify(token, env.jwtSecret);
    // reads may share a recently loaded user, anything that changes data loads its own
    const load = () => User.findById(payload.sub);
    const user = await (req.method === 'GET' ? remember(`user:${payload.sub}`, 15 * 1000, load) : load());
    // tokenVersion bumps on password change / logout-all, which kills old cookies
    if (!user || user.isBanned || user.tokenVersion !== payload.tv) return null;
    return user;
  } catch {
    return null;
  }
}

export async function requireAuth(req, res, next) {
  const user = await readUser(req);
  if (!user) {
    clearAuthCookie(res);
    throw unauthorized();
  }
  req.user = user;
  next();
}

// for public pages that show extra things when logged in
export async function optionalAuth(req, res, next) {
  req.user = await readUser(req);
  next();
}

export function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin') throw forbidden('Admins only');
  next();
}
