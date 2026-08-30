// Ensure a local .env exists. Runs automatically before dev/build via npm
// "pre" hooks, so a fresh clone works on Windows, macOS and Linux without any
// manual copy command. Never overwrites an existing .env.
import { existsSync, copyFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const env = join(root, '.env');
const example = join(root, '.env.example');

if (!existsSync(env)) {
  if (existsSync(example)) {
    copyFileSync(example, env);
    console.log('Created .env from .env.example (edit it to add your own secrets).');
  } else {
    console.warn('No .env or .env.example found — you may need to set DATABASE_URL.');
  }
}
