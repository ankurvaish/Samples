// One-command launcher: sets everything up on first run, starts the server, and
// opens the app in your browser. Cross-platform (Windows, macOS, Linux).
//
//   node scripts/launch.mjs      (or: npm run launch)
//
// Double-clickable wrappers: launch.command (macOS), launch.bat (Windows).
import { execSync, spawn } from 'node:child_process';
import { existsSync, copyFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import http from 'node:http';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = process.env.PORT || '3000';
const URL = `http://localhost:${PORT}`;
const log = (m) => console.log(`\x1b[36m▸ ${m}\x1b[0m`);
const run = (cmd) => execSync(cmd, { cwd: root, stdio: 'inherit' });

function ping() {
  return new Promise((resolve) => {
    const req = http.get(`${URL}/login`, (res) => { res.resume(); resolve(true); });
    req.on('error', () => resolve(false));
    req.setTimeout(1500, () => { req.destroy(); resolve(false); });
  });
}

function openBrowser(url) {
  const platform = process.platform;
  try {
    if (platform === 'win32') {
      execSync(`start "" "${url}"`, { shell: 'cmd.exe' });
      return;
    }
    const cmd = platform === 'darwin' ? 'open' : 'xdg-open';
    const child = spawn(cmd, [url], { detached: true, stdio: 'ignore' });
    // spawn reports a missing opener asynchronously via an 'error' event, not a
    // thrown exception — swallow it so a headless box doesn't crash the launcher.
    child.on('error', () => {});
    child.unref();
  } catch { /* ignore — the URL is printed for the user to open manually */ }
}

async function main() {
  // 1. dependencies
  if (!existsSync(join(root, 'node_modules', '.bin'))) {
    log('First run — installing dependencies (this can take a minute)…');
    run('npm install --no-audit --no-fund');
  }
  // 2. env
  const env = join(root, '.env');
  const example = join(root, '.env.example');
  if (!existsSync(env) && existsSync(example)) { copyFileSync(example, env); log('Created .env'); }
  // 3. database + seed (first run only)
  if (!existsSync(join(root, 'prisma', 'dev.db'))) {
    log('Setting up the database and demo/test data…');
    run('npx prisma db push --skip-generate');
    run('npx prisma generate');
    run('npm run db:seed');
  }

  // 4. already running?
  if (await ping()) {
    log(`App already running — opening ${URL}`);
    openBrowser(URL);
    return;
  }

  // 5. start the server (detached so it keeps running), then open the browser
  log('Starting the app…');
  const isWin = process.platform === 'win32';
  const child = spawn(isWin ? 'npm.cmd' : 'npm', ['run', 'dev'], {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, PORT },
  });

  // Poll until ready, then open browser
  const start = Date.now();
  const timer = setInterval(async () => {
    if (await ping()) {
      clearInterval(timer);
      log(`Ready! Opening ${URL}`);
      console.log(`\n  \x1b[1m\x1b[32m${URL}\x1b[0m`);
      console.log('  Log in with a test user (see the list printed above) or demo@portfolio.app / demo1234\n');
      openBrowser(URL);
    } else if (Date.now() - start > 60000) {
      clearInterval(timer);
      console.log(`\nServer is taking a while. Once it says "Ready", open ${URL} manually.`);
    }
  }, 1200);

  child.on('exit', (code) => { clearInterval(timer); process.exit(code || 0); });
}

main().catch((e) => { console.error(e); process.exit(1); });
