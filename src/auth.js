'use strict';

const crypto = require('crypto');
const { db } = require('./db');

const SESSION_HOURS = Number(process.env.SESSION_HOURS || 10);
const COOKIE = 'neispuo_sid';

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

function verifyPassword(password, stored) {
  try {
    const [algo, salt, hash] = String(stored).split('$');
    if (algo !== 'scrypt') return false;
    const candidate = crypto.scryptSync(String(password), salt, 64);
    const expected = Buffer.from(hash, 'hex');
    return candidate.length === expected.length && crypto.timingSafeEqual(candidate, expected);
  } catch {
    return false;
  }
}

function parseCookies(header) {
  const out = {};
  (header || '').split(';').forEach((part) => {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  });
  return out;
}

function createSession(userId, req) {
  const token = crypto.randomBytes(32).toString('hex');
  const expires = new Date(Date.now() + SESSION_HOURS * 3600 * 1000);
  db.prepare(
    'INSERT INTO sessions (token, user_id, expires_at, ip, user_agent) VALUES (?,?,?,?,?)'
  ).run(token, userId, expires.toISOString(), req.ip, (req.headers['user-agent'] || '').slice(0, 200));
  return { token, expires };
}

function setSessionCookie(res, token, expires) {
  const parts = [
    `${COOKIE}=${token}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Expires=${expires.toUTCString()}`,
  ];
  if (process.env.COOKIE_SECURE === '1') parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(res) {
  res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
}

/**
 * Токенът на сесията идва от:
 *   1. бисквитката `neispuo_sid` – основен начин;
 *   2. `Authorization: Bearer <token>`;
 *   3. заглавка `X-Session-Token`;
 *   4. параметър `?token=` в адреса.
 *
 * Точки 2–4 са нужни, когато страницата е отворена във вграден преглед, който
 * блокира бисквитки, или когато междинен прокси премахва заглавката Authorization.
 */
function looksLikeToken(v) {
  return typeof v === 'string' && /^[a-f0-9]{64}$/i.test(v);
}

function bearerToken(req) {
  const header = String((req.headers && req.headers.authorization) || '');
  const m = /^Bearer\s+(.+)$/i.exec(header.trim());
  return m && looksLikeToken(m[1].trim()) ? m[1].trim() : null;
}

function sessionToken(req) {
  const fromCookie = parseCookies(req.headers.cookie)[COOKIE];
  if (fromCookie) return fromCookie;
  const fromBearer = bearerToken(req);
  if (fromBearer) return fromBearer;
  const fromHeader = req.headers && req.headers['x-session-token'];
  if (looksLikeToken(fromHeader)) return fromHeader;
  const fromQuery = req.query && req.query.token;
  if (looksLikeToken(fromQuery)) return fromQuery;
  return null;
}

function loadUser(req, res, next) {
  req.user = null;
  const token = sessionToken(req);
  if (!token) return next();
  const row = db
    .prepare(
      `SELECT s.token, s.expires_at, u.id, u.username, u.full_name, u.email, u.role, u.active,
              u.staff_id, u.student_id, u.parent_id
       FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token = ?`
    )
    .get(token);
  if (!row) return next();
  if (new Date(row.expires_at).getTime() < Date.now() || !row.active) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return next();
  }
  // допълнителните роли на потребителя (основната остава в users.role)
  row.roles = [
    row.role,
    ...db.prepare('SELECT role FROM user_roles WHERE user_id = ? AND role <> ?').all(row.id, row.role).map((r) => r.role),
  ];
  req.user = row;
  next();
}

function requireAuth(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Изисква се вход в системата.' });
  next();
}

// ---------------------------------------------------------------- права
const ALL = ['*'];

const PERMISSIONS = require('./meta').PERMISSIONS;

function can(role, resource, action = 'read') {
  if (!role) return false;
  // системният администратор е технически суперпотребител – пълен достъп
  if (role === 'sysadmin') return true;
  const rule = PERMISSIONS[resource];
  if (!rule) return role === 'director' || role === 'sysadmin';
  const list = action === 'write' ? rule.write : rule.read;
  if (!list) return false;
  return list.includes('*') || list.includes(role);
}

/** Правата се обединяват от всички роли на потребителя. */
function canAny(user, resource, action = 'read') {
  if (!user) return false;
  const roles = user.roles && user.roles.length ? user.roles : [user.role];
  return roles.some((role) => can(role, resource, action));
}

function hasAnyRole(user, roles) {
  if (!user) return false;
  const own = user.roles && user.roles.length ? user.roles : [user.role];
  return roles.some((r) => own.includes(r));
}

function requirePermission(resource, action = 'read') {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Изисква се вход в системата.' });
    if (!canAny(req.user, resource, action)) {
      return res.status(403).json({ error: 'Нямате права за тази операция.' });
    }
    next();
  };
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Изисква се вход в системата.' });
    if (!hasAnyRole(req.user, roles)) {
      return res.status(403).json({ error: 'Нямате права за тази операция.' });
    }
    next();
  };
}

function login(req, res) {
  const { username, password } = req.body || {};
  const ip = req.ip;
  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(String(username || '').trim());
  const ok = user && user.active && verifyPassword(password, user.password_hash);
  db.prepare('INSERT INTO login_history (user_id, username, ip, success) VALUES (?,?,?,?)').run(
    user ? user.id : null,
    String(username || '').slice(0, 60),
    ip,
    ok ? 1 : 0
  );
  if (!ok) return res.status(401).json({ error: 'Невалидно потребителско име или парола.' });
  const { token, expires } = createSession(user.id, req);
  user.roles = [
    user.role,
    ...db.prepare('SELECT role FROM user_roles WHERE user_id = ? AND role <> ?').all(user.id, user.role).map((r) => r.role),
  ];
  db.prepare("UPDATE users SET last_login_at = datetime('now','localtime') WHERE id = ?").run(user.id);
  setSessionCookie(res, token, expires);
  db.prepare('INSERT INTO audit_log (user_id, username, action, entity, entity_id, details) VALUES (?,?,?,?,?,?)').run(
    user.id, user.username, 'login', 'users', String(user.id), JSON.stringify({ ip })
  );
  res.json({ user: publicUser(user), token });
}

function logout(req, res) {
  const token = sessionToken(req);
  if (token) db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
  clearSessionCookie(res);
  res.json({ ok: true });
}

function publicUser(u) {
  const roles = u.roles && u.roles.length ? u.roles : [u.role];
  return {
    id: u.id,
    username: u.username,
    full_name: u.full_name,
    email: u.email,
    role: u.role,
    roles,
    staff_id: u.staff_id,
    student_id: u.student_id,
    parent_id: u.parent_id,
    permissions: Object.keys(PERMISSIONS).filter((r) => roles.some((role) => can(role, r, 'read') || can(role, r, 'write'))),
    can_write: Object.keys(PERMISSIONS).filter((r) => roles.some((role) => can(role, r, 'write'))),
  };
}

module.exports = {
  hashPassword,
  verifyPassword,
  loadUser,
  sessionToken,
  canAny,
  hasAnyRole,
  requireAuth,
  requirePermission,
  requireRole,
  can,
  login,
  logout,
  publicUser,
  COOKIE,
  ALL,
};
