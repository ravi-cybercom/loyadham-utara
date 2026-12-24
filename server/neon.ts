// Neon Functions runs this file, next to the database, with DATABASE_URL already set.
import { handle } from './app.js';

export default { fetch: handle };
