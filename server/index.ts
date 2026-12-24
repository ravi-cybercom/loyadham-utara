// The same server on your own computer, or on any machine with Node.
import 'dotenv/config';
import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import { handle } from './app.js';
import { prepareDatabase } from './db.js';

const port = Number(process.env.PORT) || 3001;

const server = createServer(async (req, res) => {
  try {
    const headers = new Headers();
    for (const [name, value] of Object.entries(req.headers)) if (value !== undefined) headers.set(name, String(value));
    const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
    const response = await handle(new Request(new URL(req.url ?? '/', 'http://localhost'), {
      method: req.method, headers, ...(hasBody ? { body: Readable.toWeb(req) as ReadableStream, duplex: 'half' } : {}),
    } as RequestInit));
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch (e) {
    console.error('[server]', e);
    if (!res.headersSent) res.writeHead(400);
    res.end();
  }
});

await prepareDatabase();
server.listen(port, () => console.log(`The server is running on http://localhost:${port}`));
