import { createHash, hkdfSync, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { HttpError, checkPassword } from '../shared/rules.js';
import type { User } from '../shared/types.js';
import { audit, getPool, toUser } from './db.js';
import { me } from './events.js';

const ROUNDS = 12;
const MAX_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

function databasePassword() {
  try {
    return new URL(process.env.DATABASE_URL ?? '').password;
  } catch {
    return '';
  }
}

let secret: string | undefined;
function jwtSecret(): string {
  if (secret) return secret;
  const fromEnv = process.env.JWT_SECRET;
  if (fromEnv && fromEnv.length >= 32) return (secret = fromEnv);
  if (fromEnv) throw new Error('JWT_SECRET must have at least 32 characters');
  // Made from the database's own password, so there is no second secret to look after
  const fromDatabase = databasePassword();
  if (fromDatabase.length >= 12) return (secret = Buffer.from(hkdfSync('sha256', fromDatabase, '', 'utara sign-in', 32)).toString('hex'));
  if (process.env.NODE_ENV === 'production') throw new Error('Set JWT_SECRET to a long random text');
  console.warn('[auth] JWT_SECRET is not set: using a random one, so everyone is signed out on restart');
  return (secret = randomBytes(32).toString('hex'));
}

export const hashPassword = (password: string) => bcrypt.hash(password, ROUNDS);

// Ties a token to the current password, so changing it signs out other devices.
const stamp = (passwordHash: string) => createHash('sha256').update(passwordHash).digest('hex').slice(0, 16);

const sign = (id: string, passwordHash: string) =>
  jwt.sign({ sub: id, v: stamp(passwordHash) }, jwtSecret(), {
    algorithm: 'HS256',
    expiresIn: (process.env.JWT_EXPIRY || '7d') as jwt.SignOptions['expiresIn'],
  });

const signedOut = () => new HttpError(401, 'Please sign in again', 'SIGNED_OUT');

/** Looks the person up on every request, so a removed right stops working at once. */
export async function userFromHeader(header: string | undefined): Promise<User> {
  const token = header?.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) throw signedOut();
  const key = jwtSecret();
  let claims: jwt.JwtPayload;
  try {
    claims = jwt.verify(token, key, { algorithms: ['HS256'] }) as jwt.JwtPayload;
  } catch {
    throw signedOut();
  }
  const { rows } = await getPool().query('SELECT * FROM users WHERE id = $1', [claims.sub]);
  if (!rows.length || stamp(rows[0].password_hash) !== claims.v) throw signedOut();
  return toUser(rows[0]);
}

const DUMMY = bcrypt.hashSync(randomBytes(16).toString('hex'), ROUNDS);

export async function login(body: Record<string, unknown>) {
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body?.password === 'string' ? body.password : '';
  if (!email || !password) throw new HttpError(400, 'Please enter your email and password');

  const db = getPool();
  const { rows } = await db.query('SELECT * FROM users WHERE LOWER(email) = $1', [email]);
  const row = rows[0];
  if (row?.locked_until && row.locked_until > new Date()) {
    const minutes = Math.ceil((row.locked_until.getTime() - Date.now()) / 60_000);
    throw new HttpError(423, `Too many wrong passwords. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`);
  }
  // Compare even for an unknown email, so the time taken gives nothing away
  const ok = await bcrypt.compare(password, row?.password_hash ?? DUMMY);
  if (!row || !ok) {
    if (row) {
      await db.query(
        `UPDATE users SET
           failed_attempts = CASE WHEN failed_attempts + 1 >= $2 THEN 0 ELSE failed_attempts + 1 END,
           locked_until = CASE WHEN failed_attempts + 1 >= $2 THEN NOW() + make_interval(mins => $3) ELSE NULL END
         WHERE id = $1`,
        [row.id, MAX_ATTEMPTS, LOCK_MINUTES],
      );
    }
    throw new HttpError(401, 'That email or password is not right');
  }
  await db.query('UPDATE users SET failed_attempts = 0, locked_until = NULL WHERE id = $1', [row.id]);
  return { token: sign(row.id, row.password_hash), ...await me(toUser(row)) };
}

export async function changePassword(user: User, body: Record<string, unknown>) {
  const next = checkPassword(body.newPassword);
  const db = getPool();
  const { rows } = await db.query('SELECT password_hash FROM users WHERE id = $1', [user.id]);
  const current = typeof body.oldPassword === 'string' ? body.oldPassword : '';
  if (!(await bcrypt.compare(current, rows[0].password_hash))) throw new HttpError(400, 'Your current password is not right');
  if (current === next) throw new HttpError(400, 'Please choose a password you haven’t used here');
  const hash = await hashPassword(next);
  const { rows: updated } = await db.query(
    'UPDATE users SET password_hash = $1, force_change_pw = false, updated_at = NOW() WHERE id = $2 RETURNING *', [hash, user.id]);
  await audit(db, null, user.email, 'change_password', 'users', user.id, null, null);
  return { token: sign(user.id, hash), ...await me(toUser(updated[0])) };
}
