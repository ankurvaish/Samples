// One-command, cross-platform first-time setup: env -> schema -> demo data.
// Works identically on Windows, macOS and Linux (pure Node, no shell builtins).
import { execSync } from 'node:child_process';
import { existsSync, copyFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const run = (cmd) => execSync(cmd, { cwd: root, stdio: 'inherit' });

// 1. .env
const env = join(root, '.env');
const example = join(root, '.env.example');
if (!existsSync(env) && existsSync(example)) {
  copyFileSync(example, env);
  console.log('✓ Created .env from .env.example');
}

// 2. schema
console.log('\n▸ Creating database schema…');
run('npx prisma db push --skip-generate');
run('npx prisma generate');

// 3. demo data
console.log('\n▸ Seeding demo data…');
run('npm run db:seed');

console.log('\n✓ Setup complete. Start the app with:  npm run dev');
console.log('  Then open http://localhost:3000  (login: demo@portfolio.app / demo1234)');
