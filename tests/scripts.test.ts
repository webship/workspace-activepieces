import test from 'node:test';
import assert from 'node:assert';
import fs from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';
import { spawn, spawnSync } from 'child_process';

// Compiled, these tests run from dist/tests, so the package root is one folder further up.
const PKG = fs.existsSync(path.join(__dirname, '..', 'package.json')) ? path.join(__dirname, '..') : path.join(__dirname, '..', '..');
const FUNCTIONS = path.join(PKG, 'scripts', 'functions', 'fun-activepieces.sh');
const ACCOUNTS = path.join(PKG, 'scripts', 'activepieces-accounts.py');
const STAND_INS = path.join(PKG, 'tests', 'fixtures', 'stand-ins.sh');
const read = (f: string) => fs.readFileSync(path.join(PKG, f), 'utf8');
const tmp = (name: string) => fs.mkdtempSync(path.join(os.tmpdir(), `activepieces-${name}-`));
const IMAGE = 'ghcr.io/activepieces/activepieces@sha256:a5c27a6de7f3de4ba0192f43a0e6860f83254fb43b2bf5ab83965c44cc97d132';

// The cucumber.js webship-js 2.0.20 scaffolds (bin/init-webship.js), as far as the testing hook reads it.
const SCAFFOLD = `module.exports = {
  default: {
    timeout: 30000,
    requireModule: ['tsx/cjs'],
    require: [
      'node_modules/webship-js/tests/step-definitions/**/*.js',          // Webship-js core step definitions.
      'tests/step-definitions/**/*.js',                                  // Your custom step definitions.
    ],
    paths: ['tests/features/**/*.feature'],
    worldParameters: {
      launchUrl: process.env.LAUNCH_URL || 'http://localhost:8080',
      selectors: {
        css: {},
      },
    },
  },
};
`;

/** Run bash with the stand-ins and the plugin's functions sourced; every call of a stand-in is written to LOG. */
function bash(script: string, env: Record<string, string> = {}) {
  const dir = tmp('run');
  const log = path.join(dir, 'calls.log');
  const r = spawnSync('bash', ['-c', `source ${STAND_INS}\nsource ${FUNCTIONS}\n${script}`], { encoding: 'utf8', cwd: env.CWD || dir, env: { ...process.env, LOG: log, ...env } });
  const calls = fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : '';
  return { status: r.status, stdout: r.stdout, stderr: r.stderr, calls, dir };
}

/** A workspace with the tooling folder the installer would have filled, and a project folder. */
function workspace(kind: 'activepieces' | 'drupal') {
  const root = tmp('ws');
  const dir = path.join(root, 'dev', 'ap1');
  fs.mkdirSync(path.join(dir, '.ddev'), { recursive: true });
  fs.writeFileSync(path.join(dir, '.ddev', 'config.yaml'), `name: ap1\ntype: ${kind === 'drupal' ? 'drupal11' : 'php'}\n`);
  if (kind !== 'drupal') fs.writeFileSync(path.join(dir, '.ddev', 'config.activepieces.yaml'), '# Activepieces in this project.\n');
  fs.writeFileSync(path.join(dir, 'cucumber.js'), SCAFFOLD);
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'ap1', devDependencies: { 'webship-js': '^2.0.20' } }, null, 2));
  const scripts = path.join(root, 'core', 'scripts');
  const plug = path.join(scripts, 'plugins', 'activepieces');
  fs.mkdirSync(plug, { recursive: true });
  for (const f of ['testing/site.feature', 'scripts/activepieces-accounts.py']) {
    fs.copyFileSync(path.join(PKG, f), path.join(plug, path.basename(f)));
  }
  return { root, dir, scripts };
}

function loadConfig(file: string, env: Record<string, string> = {}) {
  const r = spawnSync(process.execPath, ['-e', 'process.stdout.write(JSON.stringify(require(process.argv[1])))', file], { encoding: 'utf8', env: { ...process.env, ...env } });
  assert.strictEqual(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
}

// The platform answers at once, and the accounts' calls are written down: no container, no network.
const STUBS = `activepieces_healthy() { echo "healthy $1" >> "$LOG" ; return 0 ; } ; activepieces_accounts() { echo "accounts $2 $3 $4" >> "$LOG" ; echo "made $3" ; } ;`;

/** A stand-in for the platform's API: sign-in, sign-up, invitations, users, kept in memory. */
function fakePlatform(): Promise<{ url: string; accounts: Map<string, string>; calls: string[]; close: () => void }> {
  const accounts = new Map<string, string>();
  const invited = new Set<string>();
  const calls: string[] = [];
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      const data = body ? JSON.parse(body) : {};
      const send = (status: number, answer: object = {}) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(answer)); };
      const who = (req.headers.authorization || '').replace('Bearer ', '');
      calls.push(`${req.method} ${req.url}`);
      if (req.url === '/api/v1/authentication/sign-in') return accounts.get(data.email) === data.password ? send(200, { token: `t-${data.email}` }) : send(401);
      if (req.url === '/api/v1/authentication/sign-up') {
        if (accounts.size > 0 && !invited.has(data.email)) return send(403);
        accounts.set(data.email, data.password);
        return send(200, { token: `t-${data.email}` });
      }
      if (req.url === '/api/v1/user-invitations' && who.startsWith('t-')) return send(201, { link: `http://x/invitation?token=inv-${data.email}&email=${data.email}` });
      if (req.url === '/api/v1/user-invitations/accept') { invited.add(String(data.invitationToken).replace(/^inv-/, '')); return send(200); }
      if (req.url!.startsWith('/api/v1/users?') && who.startsWith('t-')) return send(200, { data: [...accounts.keys()].map((e) => ({ id: `id-${e}`, email: e })) });
      if (req.method === 'DELETE' && req.url!.startsWith('/api/v1/users/id-')) { accounts.delete(req.url!.slice('/api/v1/users/id-'.length)); return send(204); }
      return send(404);
    });
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => {
    const { port } = server.address() as { port: number };
    resolve({ url: `http://127.0.0.1:${port}`, accounts, calls, close: () => server.close() });
  }));
}

function python(args: string[]): Promise<{ status: number | null; out: string }> {
  return new Promise((resolve) => {
    const p = spawn('python3', [ACCOUNTS, ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    p.stdout.on('data', (c) => { out += c; });
    p.stderr.on('data', (c) => { out += c; });
    p.on('close', (status) => resolve({ status, out }));
  });
}

test('the accounts script makes the administrator, invites and signs up the member, removes it, and prints no password', async () => {
  const platform = await fakePlatform();
  try {
    const dir = tmp('acc');
    const admin = path.join(dir, 'administrator-password');
    const member = path.join(dir, 'member-password');
    fs.writeFileSync(admin, 'Ws.admin-of-the-test\n', { mode: 0o600 });
    fs.writeFileSync(member, 'Ws.member-of-the-test', { mode: 0o600 });
    let r = await python([platform.url, 'admin', 'administrator@example.com', admin]);
    assert.strictEqual(r.status, 0, r.out);
    assert.strictEqual(r.out.trim(), 'made administrator@example.com');
    assert.strictEqual(platform.accounts.get('administrator@example.com'), 'Ws.admin-of-the-test', 'the password from its file, its line end left out');
    r = await python([platform.url, 'admin', 'administrator@example.com', admin]);
    assert.strictEqual(r.out.trim(), 'there administrator@example.com', 'a second build keeps the account');
    r = await python([platform.url, 'member', 'member@example.com', member, 'administrator@example.com', admin]);
    assert.strictEqual(r.status, 0, r.out);
    assert.strictEqual(r.out.trim(), 'made member@example.com');
    assert.ok(platform.calls.includes('POST /api/v1/user-invitations') && platform.calls.includes('POST /api/v1/user-invitations/accept'), 'invited, the invitation accepted');
    r = await python([platform.url, 'remove', 'member@example.com', 'administrator@example.com', admin]);
    assert.strictEqual(r.out.trim(), 'removed member@example.com');
    assert.ok(!platform.accounts.has('member@example.com'));
    assert.ok(platform.calls.includes('DELETE /api/v1/users/id-member@example.com'));
    const wrong = path.join(dir, 'wrong');
    fs.writeFileSync(wrong, 'nope');
    r = await python([platform.url, 'member', 'member@example.com', member, 'administrator@example.com', wrong]);
    assert.strictEqual(r.status, 1);
    assert.match(r.out, /could not sign in/);
    assert.doesNotMatch(r.out, /Ws\.|nope/, 'no password in what it says');
  } finally {
    platform.close();
  }
});

test('no default users; the user tools make and remove the member through the accounts script, its password in a 0600 file', () => {
  const { root, dir } = workspace('activepieces');
  fs.mkdirSync(path.join(dir, '.webship-activepieces'));
  const r = bash(`${STUBS} set_activepieces_users ; echo "users=\${#users[@]}" ; add_activepieces_users ; ls -l .webship-activepieces/member-password | cut -c1-10 ; cancel_activepieces_users`, { WORKSPACE_ROOT: root, doc_name: 'dev', PROJECT_NAME: 'ap1', CWD: dir });
  assert.strictEqual(r.status, 0, r.stderr + r.stdout);
  assert.match(r.stdout, /^users=0$/m);
  assert.match(r.stdout, /^-rw-------$/m, 'the password file is 0600');
  assert.match(r.calls, /^accounts member member@example\.com \S+\/\.webship-activepieces\/member-password$/m, 'the file is named, never the password');
  assert.match(r.calls, /^accounts remove member@example\.com $/m);
  assert.match(r.stdout, /The member member@example\.com is removed\./);
  assert.ok(!fs.existsSync(path.join(dir, '.webship-activepieces', 'member-password')), 'its file removed with it');
});

test('the testing hook adds the step pack, the accounts read from the project\'s files at the run, the address and a first feature, once', () => {
  const { dir, scripts } = workspace('activepieces');
  fs.mkdirSync(path.join(dir, '.webship-activepieces'));
  fs.writeFileSync(path.join(dir, '.webship-activepieces', 'administrator-password'), 'Ws.from-the-file\n');
  const r = bash(`testing_configure_activepieces ${dir}`, { WORKSPACE_SCRIPTS: scripts, PROJECT_NAME: 'ap1' });
  assert.strictEqual(r.status, 0, r.stderr + r.stdout);
  assert.strictEqual(JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).devDependencies['@webship-js/activepieces-steps'], '^2.0.1');
  const src = fs.readFileSync(path.join(dir, 'cucumber.js'), 'utf8');
  assert.doesNotMatch(src, /Ws\.from-the-file/, 'the password is never written into cucumber.js');
  const config = loadConfig(path.join(dir, 'cucumber.js'), { ADMINISTRATOR_PASSWORD: '', MEMBER_PASSWORD: '' }).default;
  assert.ok(config.require.includes('node_modules/@webship-js/activepieces-steps/tests/step-definitions/*.js'));
  assert.strictEqual(config.worldParameters.users.administrator.email, 'administrator@example.com');
  assert.strictEqual(config.worldParameters.users.administrator.password, 'Ws.from-the-file', 'read from the project\'s file at the run');
  assert.strictEqual(config.worldParameters.users.member.email, 'member@example.com');
  assert.strictEqual(config.worldParameters.users.member.password, undefined, 'none until the member is made');
  assert.strictEqual(loadConfig(path.join(dir, 'cucumber.js'), { ADMINISTRATOR_PASSWORD: 'Ws.env' }).default.worldParameters.users.administrator.password, 'Ws.env', 'the environment wins');
  assert.strictEqual(config.worldParameters.launchUrl, 'https://ap1.ddev.site');
  assert.ok(fs.existsSync(path.join(dir, 'tests', 'features', 'site.feature')));
  const again = bash(`testing_configure_activepieces ${dir}`, { WORKSPACE_SCRIPTS: scripts, PROJECT_NAME: 'ap1' });
  assert.doesNotMatch(again.stdout, /cucumber\.js:|package\.json:|site\.feature/, 'a second run adds nothing');
});

test('the testing hook leaves any other project alone', () => {
  const { dir, scripts } = workspace('drupal');
  const r = bash(`testing_configure_activepieces ${dir}`, { WORKSPACE_SCRIPTS: scripts });
  assert.strictEqual(r.status, 0);
  assert.strictEqual(r.stdout, '');
});

test('a new project on DDEV: the image as a service of the project, DDEV\'s PostgreSQL, nginx sending the address to it, its settings and administrator', () => {
  const { root, scripts } = workspace('drupal');
  const r = bash(`${STUBS} activepieces_build`, { WORKSPACE_SCRIPTS: scripts, WORKSPACE_ROOT: root, doc_name: 'dev', PROJECT_NAME: 'ap2', INSTALL: 'yes' });
  assert.strictEqual(r.status, 0, r.stdout + r.stderr);
  const dir = path.join(root, 'dev', 'ap2');
  const own = path.join(dir, '.webship-activepieces');
  assert.strictEqual(fs.statSync(own).mode & 0o777, 0o700);
  for (const f of ['administrator-password', 'activepieces.env', 'encryption-key', 'jwt-secret']) assert.strictEqual(fs.statSync(path.join(own, f)).mode & 0o777, 0o600, f);
  const password = fs.readFileSync(path.join(own, 'administrator-password'), 'utf8');
  const key = fs.readFileSync(path.join(own, 'encryption-key'), 'utf8');
  const jwt = fs.readFileSync(path.join(own, 'jwt-secret'), 'utf8');
  assert.match(password, /^Ws\.[0-9a-f]{24}$/, 'a special character, as the platform asks');
  assert.match(key, /^[0-9a-f]{32}$/);
  assert.match(jwt, /^[0-9a-f]{64}$/);
  for (const s of [password, key, jwt]) assert.ok(!r.calls.includes(s) && !r.stdout.includes(s), 'no secret on a command line or in the output');
  const env = fs.readFileSync(path.join(own, 'activepieces.env'), 'utf8').split('\n');
  for (const line of ['AP_EDITION=ce', 'AP_TELEMETRY_ENABLED=false', 'AP_FRONTEND_URL=https://ap2.ddev.site', 'AP_PORT=80', 'AP_DB_TYPE=POSTGRES', 'AP_POSTGRES_HOST=db', 'AP_POSTGRES_DATABASE=db', 'AP_REDIS_TYPE=MEMORY', `AP_ENCRYPTION_KEY=${key}`, `AP_JWT_SECRET=${jwt}`]) {
    assert.ok(env.includes(line), line.replace(/=.{20,}$/, '=…'));
  }
  const compose = fs.readFileSync(path.join(dir, '.ddev', 'docker-compose.activepieces.yaml'), 'utf8');
  assert.ok(compose.includes(`image: ${IMAGE}`));
  assert.match(compose, /env_file:\n {6}- \.\.\/\.webship-activepieces\/activepieces\.env/);
  const nginx = fs.readFileSync(path.join(dir, '.ddev', 'nginx_full', 'nginx-site.conf'), 'utf8');
  assert.match(nginx, /proxy_pass http:\/\/activepieces:80;/);
  assert.doesNotMatch(nginx, /ddev-generated/);
  assert.match(r.calls, /ddev config --project-type=php --docroot= --database=postgres:17 --project-name=ap2 --auto[\s\S]*ddev start -y\n[\s\S]*healthy /);
  assert.match(r.calls, /^rt_memory activepieces 4g\nrt_memory web 2g\nrt_memory db 1g$/m, 'the app, DDEV\'s web container and the database capped through the core');
  assert.match(r.calls, /^accounts admin administrator@example\.com \S+\/\.webship-activepieces\/administrator-password$/m, 'the administrator made, its password\'s file named');
  assert.match(r.stdout, /Go to https:\/\/ap2\.ddev\.site/);
  const again = bash(`${STUBS} activepieces_write_own ${dir} ; activepieces_write_env ${dir} https://ap2.ddev.site 80`, { WORKSPACE_SCRIPTS: scripts });
  assert.strictEqual(again.status, 0, again.stderr);
  assert.strictEqual(fs.readFileSync(path.join(own, 'encryption-key'), 'utf8'), key, 'the encryption key is kept: the connections stay readable');
  assert.strictEqual(fs.readFileSync(path.join(own, 'administrator-password'), 'utf8'), password);
});

test('a project that does not start stops the build, and says so', () => {
  const { root, scripts } = workspace('drupal');
  const r = bash(`${STUBS} activepieces_build`, { WORKSPACE_SCRIPTS: scripts, WORKSPACE_ROOT: root, doc_name: 'dev', PROJECT_NAME: 'ap8', INSTALL: 'yes', FAIL: 'start' });
  assert.strictEqual(r.status, 1);
  assert.doesNotMatch(r.calls, /accounts admin/);
});

test('an older Workspace, without the core\'s memory limit: said, before anything is made', () => {
  const { root, scripts } = workspace('drupal');
  const r = bash('unset -f rt_memory ; activepieces_build', { WORKSPACE_SCRIPTS: scripts, WORKSPACE_ROOT: root, doc_name: 'dev', PROJECT_NAME: 'ap6' });
  assert.strictEqual(r.status, 1);
  assert.match(r.stdout, /needs Webship Workspace 1\.0\.60 or newer/);
  assert.doesNotMatch(r.calls, /ddev config/);
});

test('a bad name or an unproven runtime stop the build before anything is made', () => {
  const { root, scripts } = workspace('drupal');
  const r = bash('activepieces_build', { WORKSPACE_SCRIPTS: scripts, WORKSPACE_ROOT: root, doc_name: 'dev', PROJECT_NAME: 'Bad_Name' });
  assert.strictEqual(r.status, 1);
  assert.doesNotMatch(r.calls, /drop_database|ddev config/);
  for (const rt of ['podman', 'kubernetes', 'lando']) {
    const l = bash(`runtime_of() { echo ${rt} ; } ; activepieces_build`, { WORKSPACE_SCRIPTS: scripts, WORKSPACE_ROOT: root, doc_name: 'dev', PROJECT_NAME: 'ap4' });
    assert.strictEqual(l.status, 1);
    assert.match(l.stdout, /not proven for it yet/);
    assert.doesNotMatch(l.calls, /ddev config/);
  }
});

test('on docker: the image as the stack, its pieces\' folder given to the stack\'s user, its own start as the server on 8080, capped', () => {
  const { root, scripts } = workspace('drupal');
  const stubs = `runtime_of() { echo docker ; } ; rt_url() { echo http://127.0.0.1:8600 ; } ; rt_claim() { echo "rt_claim $*" >> "$LOG" ; } ; rt_stack() { echo "rt_stack $*" >> "$LOG" ; } ; rt_serve() { echo "rt_serve $*" >> "$LOG" ; } ; rt_web_build() { echo "rt_web_build $1: $(grep -v '^#' | tr '\\n' ' ')" >> "$LOG" ; } ;`;
  const r = bash(`${stubs} ${STUBS} activepieces_build`, { WORKSPACE_SCRIPTS: scripts, WORKSPACE_ROOT: root, doc_name: 'dev', PROJECT_NAME: 'ap5', INSTALL: 'yes' });
  assert.strictEqual(r.status, 0, r.stdout + r.stderr);
  assert.match(r.calls, /ddev config --project-type=generic --webserver-type=generic --docroot= --database=postgres:17 --project-name=ap5/);
  assert.match(r.calls, /^rt_claim activepieces$/m);
  assert.ok(r.calls.includes(`rt_stack image ${IMAGE}\n`));
  assert.match(r.calls, /^rt_web_build activepieces: RUN mkdir -p \/usr\/src\/app\/cache \/usr\/src\/app\/redis-binaries && chown www-data:www-data \/usr\/src\/app && chown -R www-data:www-data \/usr\/src\/app\/cache \/usr\/src\/app\/redis-binaries ENTRYPOINT \["tini", "--"\] ENV AP_PORT=8080 HEALTHCHECK --interval=10s --timeout=5s --start-period=600s --retries=5 CMD curl -fsS "http:\/\/localhost:\$\{AP_PORT:-80\}\/api\/v1\/health" \|\| exit 1 $/m, 'the image\'s entrypoint cut down to tini, so the stack\'s start runs');
  assert.match(r.calls, /^rt_serve 8080 set -a ; \. \.\/\.webship-activepieces\/activepieces\.env ; set \+a ; cd \/usr\/src\/app && exec \.\/docker-entrypoint\.sh$/m);
  assert.match(r.calls, /^rt_memory web 4g\nrt_memory db 1g\nrt_memory mail 128m$/m, 'the app, its database and the stack\'s mail catcher capped');
  const env = fs.readFileSync(path.join(root, 'dev', 'ap5', '.webship-activepieces', 'activepieces.env'), 'utf8');
  assert.match(env, /^AP_FRONTEND_URL=http:\/\/127\.0\.0\.1:8600$/m);
  assert.match(env, /^AP_PORT=8080$/m, 'a port the stack\'s user may take');
  assert.ok(!fs.existsSync(path.join(root, 'dev', 'ap5', '.ddev', 'docker-compose.activepieces.yaml')), 'no DDEV files off DDEV');
  assert.doesNotMatch(r.calls + r.stdout, /ddev\.site/);
});

test('the first feature names no platform in the words of a step', () => {
  const lines = read('testing/site.feature').split('\n').filter((l) => /^\s*(Given|When|Then|And|But) /.test(l));
  assert.ok(lines.length >= 6);
  for (const s of lines) assert.doesNotMatch(s.replace(/"[^"]*"/g, '""'), /activepieces/i, s);
});
