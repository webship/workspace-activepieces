<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/webship/workspace-activepieces/1.0.x/assets/logo-dark.svg">
    <img src="https://raw.githubusercontent.com/webship/workspace-activepieces/1.0.x/assets/logo.svg" alt="Activepieces logo: this plugin supports Activepieces" width="280">
  </picture>
</p>

# @webship.co/workspace-activepieces

<!-- links:start -->
**Links:** [npm](https://www.npmjs.com/package/@webship.co/workspace-activepieces) · [GitHub](https://github.com/webship/workspace-activepieces) · [Issues](https://github.com/webship/workspace-activepieces/issues) · [Changelog](https://github.com/webship/workspace-activepieces/blob/1.0.x/CHANGELOG.md) · [Docs](https://webship.co/docs/webship-workspace/1.0.x/plugins/activepieces) · [Webship Workspace](https://webship.co/docs/webship-workspace/1.0.x)
<!-- links:end -->

Activepieces for the [Webship Workspace](https://github.com/webship/workspace) dashboard: a builder that runs
[Activepieces](https://github.com/activepieces/activepieces), the open-source automations platform, from its official
image with the project's PostgreSQL; the [step pack for Activepieces](https://github.com/webship/activepieces-steps)
wired into the testing setup of such a project; and its AI items (two agents, a skill, a command and two prompts for
building and testing Activepieces projects), each listed in the workspace folder of its kind.

- **The Community Edition of a release, from GHCR by digest:**

  | Release | Image |
  | --- | --- |
  | 0.94.0-hotfix.1 (2026-12-01) | `ghcr.io/activepieces/activepieces@sha256:a5c27a6de7f3de4ba0192f43a0e6860f83254fb43b2bf5ab83965c44cc97d132` |

- **The project's PostgreSQL 17** (the core's own, db/db/db) is the platform's database: the row's Backup and Restore
  dump and load it as for any project. Its queue is kept in the app's memory (`AP_REDIS_TYPE=MEMORY`): no Redis to run.
- **The administrator** (administrator@example.com, the first account signed up, so the platform's admin) is made at
  the first start through the platform's own API, its password in `.webship-activepieces/administrator-password`
  (0600). The encryption key and the JWT secret are made once and kept, so the connections a person saved stay
  readable after a new build.
- **Every container capped** through the core's runtime layer: the app 4 GB, PostgreSQL 1 GB, and DDEV's web
  container 2 GB on DDEV (the suite's browser runs there) or the stack's mail catcher 128 MB on Docker Compose. The
  app and its worker share one container: they start at about 1.3 GB and came to 3.1 GB with the first piece sync
  and the step pack's suite run twice; a 2 GB cap stopped them once, a 1 GB cap stops them at their start (the server out of heap). A person with
  less memory lowers it in `core/config/plugin.activepieces.settings.yml` (`memory: activepieces=3g` on DDEV,
  `web=3g` elsewhere), at their own risk.
- **On DDEV,** the image runs as a service of the project (`.ddev/docker-compose.activepieces.yaml`), and DDEV's nginx
  sends the project's address to it (the plugin's own `.ddev/nginx_full/nginx-site.conf`, with the scheme in
  `X-Forwarded-Proto` and the builder's WebSocket).
- **On Docker Compose,** the image is the runtime layer's generic stack (its web container), and its own start
  (`docker-entrypoint.sh`) is the server, on port 8080: the stack runs it as the host's user, who may not take port
  80. What the app writes in its own folder (the pieces it loads, the in-memory queue's files) is given to that user
  at the build; the image's entrypoint is cut down to `tini`, so the stack's start runs, and `AP_PORT` is set in the
  image, so its own health check asks the right port, with ten minutes for the first start (the migrations and the
  pieces).

### Community Edition only

Activepieces is MIT, except two folders under a commercial licence: `packages/ee/` and
`packages/server/api/src/app/ee/`. The plugin runs the Community Edition only (`AP_EDITION=ce`), turns on no feature of
the other editions, and carries no code of the platform: the image comes from GHCR. Telemetry is off
(`AP_TELEMETRY_ENABLED=false`).

### A newer release

The builder pins one release, in one place: `ACTIVEPIECES_IMAGE` in `scripts/functions/fun-activepieces.sh`. To take a
newer one: read its digest (`docker buildx imagetools inspect ghcr.io/activepieces/activepieces:<release>`), put it
and its name there (and in the step pack's demo), and run the proofs of the Runtimes table again.

## Install

```bash
cd ~/workspace
bash core/scripts/plugins.sh --require activepieces --with-needs     # npm install into the dashboard
bash core/scripts/plugins.sh --activate activepieces --with-needs    # plugins.activepieces in settings.yml
bash core/scripts/plugins.sh --install activepieces                  # the builder, functions, args, AI items
bash core/scripts/plugins.sh --configure activepieces                # nothing to configure: it has no settings file
```

Or the same steps with the core's command line, from the workspace: `webship-workspace plugin require activepieces --with-needs`, then `plugin activate`, `plugin install` (and `plugin configure`) with the same name.

The same four steps are buttons on the dashboard's **Settings → Plugins** page.

| What | Lands in |
| --- | --- |
| `cmd-activepieces-project.sh` | every active sites folder: `dev/`, `test/`, `sandboxes/`, `demos/` |
| The agents `activepieces-builder`, `activepieces-tester` | `ai-agents/` |
| The skill `activepieces-scenarios` | `ai-skills/` |
| The command `/activepieces-test` | `ai-commands/` |
| The prompts `activepieces-build-and-test`, `activepieces-scenarios-for-a-project` | `ai-prompts/` |

## What it needs

A workspace starts empty, so the manifest says what else this plugin needs (`needs`):

- one sites folder, for the builder: `dev`, `test`, `sandboxes`, `demos` (`dev` is the one added when none is there).
- `ai-agents`, `ai-skills`, `ai-commands` and `ai-prompts`: the AI folders its items are placed in.
- Webship Workspace 1.0.60 or newer: the containers are capped through the core's runtime layer (`rt_memory`). An
  older workspace is told so before anything is made.
- 6 GB of free memory for a project, 8 GB while its suite runs on DDEV: the app's cap and its database's, with room
  to spare.

Everything Activepieces does runs in its containers, through the container tool the workspace already needs. The
accounts are made from this machine through the project's address, with the Python the workspace already needs.

## What the package holds

| Path | What it is |
| --- | --- |
| `commands/cmd-activepieces-project.sh` | The builder, in the Build list as **Activepieces (automations, Community Edition)** |
| `scripts/functions/fun-activepieces.sh` | The bash functions behind it; the names the core's tools look for (`set_activepieces_users`, `add_activepieces_users`, `cancel_activepieces_users`, `testing_configure_activepieces`, `activepieces_is_project`) |
| `scripts/args/arg-activepieces.sh` | Its argparse; the Build form draws the builder's flags from it |
| `scripts/activepieces-accounts.py` | Makes the administrator, invites and signs up the member, removes it: the platform's own API, passwords read from files |
| `testing/site.feature` | The first feature a project gets when testing is set up |
| `ai/` | The agents, the skill, the command and the prompts |
| `src/index.ts` | `register(api)`: what the assistant is told about Activepieces here |
| `features/activepieces.feature`, `features/activepieces-runtimes.feature` | Scenarios for the dashboard's own browser suite |

## Users and roles

None yet: the plugin makes no test account today.

More roles: planned (`administrator`, `member`).

Roles as Activepieces documents them: https://github.com/activepieces/activepieces/blob/main/brain/knowledge/platform-editions-ee/ee-projects-rbac.md

## The commands

### Build and serve

```bash
cd ~/workspace/dev
bash cmd-activepieces-project.sh flows --install                   # 0.94.0-hotfix.1, at https://flows.ddev.site
bash cmd-activepieces-project.sh flows --install --runtime docker  # on Docker Compose
```

The builder deletes a project of the same name first. The project's folder holds `.webship-activepieces/` (0700):
`activepieces.env` (the app's settings, 0600), `administrator-password`, `encryption-key`, `jwt-secret` (0600 each),
`activepieces-accounts.py`. The first start runs the migrations; the platform then fetches its pieces' metadata in the
background for some minutes, and a piece shows in the builder's picker once it is there.

On DDEV the app starts only once PostgreSQL is healthy, and its worker runs one flow at a time
(`AP_WORKER_CONCURRENCY=1`). `ddev config` and `ddev start` run one at a time on the machine: the builder holds the
lock the dashboard and the core's ddev wrapper hold (`.ddev-router.lock` in the workspace folder; `WORKSPACE_DDEV_LOCK`
names another file), so two builds never recreate DDEV's router at once. The builder waits for the app by asking it
again, not by sleeping. Two optional keys in `core/config/plugin.activepieces.settings.yml` set how long: `wait` (the
seconds it waits for the app to answer, 600 by default) and `lock_wait` (the seconds it waits for the lock, 1800).

### Backup and restore

The database is the project's PostgreSQL: the row's Backup archives the folder and dumps the database with the core's
own PostgreSQL dump; Restore loads it back. The folder keeps the encryption key the saved connections need.

### Test a project

```bash
bash cmd-tools-add-users.sh flows activepieces   # the member, for the scenarios that need one
bash cmd-tools-testing.sh flows                   # webship-js, the step pack, the accounts and their password files, a first feature
bash cmd-tools-testing.sh flows --run
```

The testing hook (`testing_configure_activepieces`) adds `@webship-js/activepieces-steps` to the project's
`package.json`, its step definitions to `cucumber.js` after webship-js's own, the project's address as the launch URL,
the accounts by handle (`administrator`, `member`) with their passwords read at the run from the project's files (or
`ADMINISTRATOR_PASSWORD` and `MEMBER_PASSWORD`), never written into `cucumber.js`, and `tests/features/site.feature`.

### Runtimes

| Runtime | The address | Proven with this builder |
| --- | --- | --- |
| DDEV (the default) | `https://<name>.ddev.site` | Yes: built from nothing with `--install` in 37 to 42 s (the administrator made through the API), the member made (0.4 s) and removed (0.9 s), the testing hook with the pack from npm (76 s), the first feature 3/3 twice on a platform built a minute before, the core's PostgreSQL backup (21 s), a stop (7 s) and start (answering after 22 s), both accounts signing in after it; memory.peak: the app 3214 MiB of 4 GiB, PostgreSQL 506 MiB of 1 GiB, DDEV's web 1036 MiB of 2 GiB (the suite's browser) |
| Docker Compose (`--runtime docker`) | `http://127.0.0.1:<port>` | Yes: built from nothing with `--install` in 107 s (the stack's image built once), the member made, the testing hook, the first feature 3/3 twice, the step pack's own suite 12/12 (58 steps) against it, a backup (10 s), a stop (3 s) and start (answering after 10 s); memory.peak: the app 2707 MiB of 4 GiB, PostgreSQL 881 MiB of 1 GiB, the mail catcher 20 MiB of 128 MiB |

Each proof ran the Community Edition of Activepieces 0.94.0-hotfix.1 on core 1.0.68, with `@webship-js/activepieces-steps`
2.0.1, and no OOM kill (`journalctl -k`) once DDEV's web cap was raised to 2 GiB: at 512 MiB the kernel killed the
suite's browser twice in one run.

Lando, Docksal, Podman and Kubernetes are runtimes of the workspace too, not proven with this builder yet: it says so
and stops, before anything is made.

### Users

`cmd-tools-add-users.sh <name> activepieces` invites member@example.com and signs it up (its password in
`.webship-activepieces/member-password`, 0600, never shown); `cmd-tools-cancel-users.sh <name> activepieces` removes it
and its file.

## The AI items

| Item | Kind | What it is for |
| --- | --- | --- |
| `activepieces-builder` | agent | Builds and keeps Activepieces projects: their settings, accounts, backups, memory |
| `activepieces-tester` | agent | Writes and runs scenarios with the step pack |
| `activepieces-scenarios` | skill | The step pack's phrases, the rules that keep a suite green, three example features |
| `/activepieces-test <project>` | command | Sets the pack up when missing, matches every step, runs, reports |
| `activepieces-build-and-test` | prompt | Builds an Activepieces project and proves it |
| `activepieces-scenarios-for-a-project` | prompt | Writes and runs scenarios for its flows and connections |

Every item says the workspace is container-based (DDEV by default), and the agents and the skill send the reader to
the book *Automated Functional Testing Recipes* first.

```gherkin
Feature: A flow that answers a call

  Scenario: A webhook flow answers a call, and its run is listed
    Given I am signed in to the automations platform as "administrator"
    When I create a flow named "First Echo"
    And I choose the "Catch Webhook" trigger of "Webhook"
    And I test the trigger with a call that has "value" "first"
    And I add the "Return Response" action of "Webhook" after step 1
    And I set the JSON body of the step to:
      """
      {"echo": "{{trigger['output']['queryParams']['value']}}"}
      """
    And I publish the flow
    Then a call to the flow's webhook with "value" "second" should answer "echo" "second"
    And the latest run of the flow "First Echo" should be "Succeeded"
```

## Develop it

```bash
npm install
npm test        # builds, then the unit tests: the manifest, the scripts, the accounts script, the AI items, the needs
npm run lint    # the TypeScript compiler, no output
```

CI runs the same on Node.js 24 and 26, checks that every shell script parses, and runs the plugin's webship-js
features against a dashboard with the plugin installed (`featuresSite`:
`cmd-activepieces-project.sh ci-activepieces --install --runtime docker`).

## Sponsor

Webship-js, its step packs, Webship Workspace and its plugins are free and open source. If they help your team, please [sponsor Webship](https://webship.co/sponsor). Sponsorship keeps them working with every new release of the platforms they test.

## License

ISC (see `LICENSE`). The package carries no code of Activepieces.

## Logo

The logo is Activepieces' own (`docs/resources/logo/light.svg` and `dark.svg` of github.com/activepieces/activepieces),
unmodified. It is part of Activepieces' repository, under its MIT licence ("Copyright (c) 2020-2024 Activepieces
Inc."); that licence's notice applies to it, and it is not covered by this package's licence.

---

Activepieces and its logo belong to Activepieces Inc. This project is not endorsed by or affiliated with Activepieces
or its maintainers.

## Languages

The strings this plugin draws are in `i18n/en.json`, written from the sources by the core's extractor, and translated in `i18n/ar.json`, which the manifest's `translations` ships. On a dashboard drawn in Arabic the plugin's menus, pages and settings labels are in Arabic; an older dashboard shows the English text.

After changing a text a person reads, run `WORKSPACE_APP=<core>/core/workspace-app npm run i18n` and add its translation to each catalog: `npm test` fails on a string that is not in the catalogs.
