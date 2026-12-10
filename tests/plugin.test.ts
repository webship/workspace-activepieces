import test from 'node:test';
import assert from 'node:assert';
import fs from 'fs';
import path from 'path';
import { spawnSync } from 'child_process';

import { register, assistantContext, PLATFORM, COMMANDS, AGENTS } from '../src/index';

// Compiled, these tests run from dist/tests, so the package root is one folder further up.
const PKG = fs.existsSync(path.join(__dirname, '..', 'package.json')) ? path.join(__dirname, '..') : path.join(__dirname, '..', '..');
const read = (f: string) => fs.readFileSync(path.join(PKG, f), 'utf8');
const manifest = JSON.parse(read('package.json')).workspacePlugin;

test('the manifest names the plugin, and every file it names ships', () => {
  assert.strictEqual(manifest.name, PLATFORM);
  const named = [...manifest.commands.files, ...manifest.scripts.functions, ...manifest.scripts.args, ...manifest.scripts.machine,
    ...manifest.ai.agents, ...manifest.ai.skills, ...manifest.ai.commands, ...manifest.ai.prompts, ...manifest.features];
  for (const f of named) assert.ok(fs.existsSync(path.join(PKG, f)), `${f} is in the package`);
  assert.deepStrictEqual(manifest.commands.files.map((f: string) => path.basename(f)), COMMANDS);
  assert.deepStrictEqual(manifest.ai.agents.map((f: string) => path.basename(f, '.md')), AGENTS);
  assert.deepStrictEqual(manifest.commands.types, ['sites'], 'the commands go to sites folders only');
  const files: string[] = JSON.parse(read('package.json')).files;
  for (const f of named) assert.ok(files.includes(f.split('/')[0]), `${f} is published with the package`);
  assert.match(manifest.featuresSite, /^cmd-activepieces-project\.sh ci-activepieces --install --runtime docker$/, 'CI builds Activepieces on Docker Compose for the features');
});

test('the builder finds the workspace by itself, names its folder, and sources its args from where the installer puts them', () => {
  for (const f of manifest.commands.files) {
    const src = read(f);
    assert.match(src, /^#!\/usr\/bin\/env bash/, `${f} is a bash script`);
    assert.match(src, /WORKSPACE_SCRIPTS="\$\{WORKSPACE_SCRIPTS:-\$\(cd "\$\(dirname "\$\{BASH_SOURCE\[0\]\}"\)\/\.\.\/core\/scripts" && pwd\)\}"/, `${f} locates the tooling from its own path`);
    assert.match(src, /workspace\.__WORKSPACE__\.settings\.yml/, `${f} loads the settings of the folder it is installed into`);
    assert.match(src, /source \$\{WORKSPACE_SCRIPTS\}\/plugins\/activepieces\/args\/arg-[a-z-]+\.sh \|\| exit 1 ;/, `${f} reads its arguments from the plugin's args`);
    const last = src.trim().split('\n').pop() as string;
    assert.match(read('scripts/functions/fun-activepieces.sh'), new RegExp(`^function ${last.replace(/ ;$/, '')}\\(\\)`, 'm'), `${f} ends by calling a function the plugin defines`);
  }
  assert.match(read('commands/cmd-activepieces-project.sh'), /^# workspace-name: Activepieces \(automations, Community Edition\)$/m, 'the builder carries the name the Build list shows');
});

test('every shell script parses', () => {
  for (const f of [...manifest.commands.files, ...manifest.scripts.functions, ...manifest.scripts.args]) {
    const r = spawnSync('bash', ['-n', path.join(PKG, f)], { encoding: 'utf8' });
    assert.strictEqual(r.status, 0, `${f}: ${r.stderr}`);
  }
});

test('the functions carry the names the core\'s tools look for, and run the official image on GHCR by digest', () => {
  const src = read('scripts/functions/fun-activepieces.sh');
  for (const fn of ['set_activepieces_users', 'add_activepieces_users', 'cancel_activepieces_users', 'testing_configure_activepieces', 'activepieces_build', 'activepieces_is_project']) {
    assert.match(src, new RegExp(`^function ${fn}\\(\\) \\{`, 'm'), `${fn} is defined`);
  }
  for (const fn of ['activepieces_export_db', 'activepieces_import_db', 'activepieces_db_extension']) {
    assert.doesNotMatch(src, new RegExp(`^function ${fn}\\(`, 'm'), `no database hook: the core dumps and loads PostgreSQL itself (${fn})`);
  }
  assert.match(src, /^readonly ACTIVEPIECES_IMAGE='ghcr\.io\/activepieces\/activepieces@sha256:a5c27a6de7f3de4ba0192f43a0e6860f83254fb43b2bf5ab83965c44cc97d132';/m, '0.94.0-hotfix.1 from GHCR, by digest');
  assert.match(src, /^readonly ACTIVEPIECES_DATABASE='postgres:17';$/m, 'the project\'s PostgreSQL 17');
  assert.match(src, /echo "AP_EDITION=ce"/, 'the Community Edition only');
  assert.match(src, /echo "AP_TELEMETRY_ENABLED=false"/, 'no telemetry');
  assert.match(src, /echo "AP_POSTGRES_HOST=db"/, 'the project\'s database');
  assert.doesNotMatch(src, /:latest\b|@latest\b/, 'nothing is taken at latest');
  assert.match(src, /^readonly ACTIVEPIECES_STEPS_VERSION='\^2\.0\.\d+';$/m, 'the testing setup takes the pack\'s release line');
  assert.doesNotMatch(src, /ddev stop -y/, 'ddev stop takes no -y');
  assert.match(src, /proxy_pass http:\/\/activepieces:\$\{ACTIVEPIECES_PORT\};/, 'DDEV\'s nginx sends the address to Activepieces');
  assert.match(src, /proxy_set_header Upgrade \\\$http_upgrade;/, 'and its WebSocket');
  assert.match(src, /proxy_set_header X-Forwarded-Proto \\\$forwarded_proto;/, 'and tells it the scheme');
  assert.match(src, /rt_stack image "\$\{ACTIVEPIECES_IMAGE\}"/, 'off DDEV the image is the stack');
  for (const line of src.split('\n')) {
    if (/^\s*(npm|node|bun|psql) /.test(line)) assert.fail(`a tool of the app runs on the host: ${line.trim()}`);
  }
});

test('the accounts script reads passwords from files, never from a command line, and prints none', () => {
  const py = read('scripts/activepieces-accounts.py');
  assert.match(py, /def secret\(path\):/);
  assert.match(py, /'\/api\/v1\/user-invitations'/, 'a member joins by invitation');
  assert.match(py, /'trackEvents': False, 'newsLetter': False/, 'no tracking, no newsletter');
  assert.doesNotMatch(py, /os\.environ|getenv/, 'nothing from the environment');
  assert.doesNotMatch(py, /print\([^)]*password/i, 'no password printed');
  const r = spawnSync('python3', ['-c', `import ast,sys; ast.parse(open(sys.argv[1]).read())`, path.join(PKG, 'scripts', 'activepieces-accounts.py')], { encoding: 'utf8' });
  assert.strictEqual(r.status, 0, r.stderr);
});

test('register() adds the assistant context and nothing else', () => {
  const calls: string[] = [];
  const api: any = { name: 'activepieces', addAssistantContext: (fn: () => string) => calls.push(fn()) };
  register(api);
  assert.strictEqual(calls.length, 1);
  assert.strictEqual(calls[0], assistantContext());
  for (const c of COMMANDS) assert.ok(calls[0].includes(c), `the assistant is told about ${c}`);
  for (const a of AGENTS) assert.ok(calls[0].includes(a), `the assistant is told about ${a}`);
  assert.ok(calls[0].includes('cmd-tools-testing.sh <name>'), 'and how a project gets the step pack');
  assert.ok(calls[0].includes('Community Edition'), 'and that only the Community Edition is used');
});

test('the docs say container-based, name only what ships, and carry no personal value', () => {
  const docs = ['README.md', ...manifest.ai.agents, 'scripts/functions/fun-activepieces.sh'];
  for (const f of docs) {
    const src = read(f);
    assert.doesNotMatch(src, /DDEV-only/i, `${f}: the workspace is container-based, DDEV by default`);
    assert.doesNotMatch(src, /\/home\/(?!YOUR_USER)[a-z]/, `${f} carries no personal path`);
    const mails = src.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[a-z]{2,}/g) || [];
    for (const m of mails) assert.match(m, /@example\.(com|org)$/, `${f}: ${m} is not an example address`);
  }
  for (const c of COMMANDS) assert.ok(read('README.md').includes(c), `the README lists ${c}`);
});
