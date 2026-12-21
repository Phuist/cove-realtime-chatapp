import { randomBytes } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';

const secretsPath = '/var/lib/cove/jwt.json';
let savedSecrets;
try {
  savedSecrets = await readFile(secretsPath, 'utf8');
} catch (error) {
  if (error.code !== 'ENOENT') throw error;

  savedSecrets = JSON.stringify({
    access: randomBytes(32).toString('hex'),
    refresh: randomBytes(32).toString('hex'),
  });
  await writeFile(secretsPath, savedSecrets, { flag: 'wx', mode: 0o600 });
}

let secrets;
try {
  secrets = JSON.parse(savedSecrets);
} catch {
  throw new Error('Unable to read the local JWT keys');
}

process.env.ACCESS_TOKEN_SECRET = secrets.access;
process.env.REFRESH_TOKEN_SECRET = secrets.refresh;

await import('./server.js');
