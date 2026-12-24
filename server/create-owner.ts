// npm run create-owner -- someone@example.org "Their name"
//   Makes the first Owner, or gives an existing user a new password, and prints it.
// npm run create-owner -- --first   (used when the server goes online)
//   Makes the Owner from OWNER_EMAIL and OWNER_PASSWORD, only while there are no users at all.
//   With RESET_OWNER=true it also gives that Owner the password again. Prints nothing private.
import 'dotenv/config';
import { randomBytes } from 'node:crypto';
import { checkEmail, checkPassword, cleanName } from '../shared/rules.js';
import { permissionSet } from '../shared/access.js';
import { hashPassword } from './auth.js';
import { closePool, getPool, prepareDatabase } from './db.js';

const online = process.argv[2] === '--first';
const email = checkEmail(online ? process.env.OWNER_EMAIL?.trim() : process.argv[2]);
const password = online ? checkPassword(process.env.OWNER_PASSWORD) : randomBytes(9).toString('base64url');
const name = cleanName(online ? process.env.OWNER_NAME : process.argv[3]) || email.split('@')[0];

await prepareDatabase();
const { rows } = await getPool().query('SELECT COUNT(*)::int AS n FROM users');
if (online && rows[0].n > 0 && process.env.RESET_OWNER !== 'true') {
  console.log('There is an Owner already, so nothing changed.');
} else {
  await getPool().query(
    `INSERT INTO users (email, password_hash, name, role, permissions, force_change_pw) VALUES ($1,$2,$3,'Owner',$4,true)
     ON CONFLICT (email) DO UPDATE SET password_hash = $2, role = 'Owner', permissions = $4,
       force_change_pw = true, failed_attempts = 0, locked_until = NULL, updated_at = NOW()`,
    [email, await hashPassword(password), name, JSON.stringify(permissionSet('all'))]);
  console.log(online ? 'The Owner is ready.' : `Owner ready.\n  Email:              ${email}\n  Temporary password: ${password}`);
  console.log('The site asks for a new password at the first sign-in.');
}
await closePool();
