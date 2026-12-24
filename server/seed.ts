// npm run seed              adds made-up rooms and guests
// npm run seed -- remove    takes them away again
import 'dotenv/config';
import { closePool, prepareDatabase } from './db.js';
import { addTestData, removeTestData } from './test-data.js';

await prepareDatabase();
console.log(await (process.argv[2] === 'remove' ? removeTestData() : addTestData()).finally(closePool));
