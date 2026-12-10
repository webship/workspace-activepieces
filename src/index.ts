/**
 * Activepieces for Webship Workspace: a plugin for Activepieces, the open-source automations platform (its Community
 * Edition).
 *
 * What the package carries is placed by the installer from the manifest: the builder in the sites folders, its
 * functions, argparse and machine files (the script that makes or removes an account through the platform's own API, a
 * first feature) under core/scripts/plugins/activepieces/, and its AI items (ai/) in the AI folders. The builder runs
 * the Community Edition of an Activepieces release from its official image on GHCR by digest, with the project's
 * PostgreSQL (the core's own: its backup is the core's dump). The step pack (@webship-js/activepieces-steps) goes into
 * the testing setup of such a project with the core's `cmd-tools-testing.sh <project>`. What register() adds is what
 * the assistant is told.
 *
 * Everything the dashboard is asked for goes through `api`; this package requires nothing from the dashboard's own
 * files, so it can be installed from npm and removed without a trace.
 */

import type { PluginApi } from '@webship.co/workspace-plugin-api';

/** The plugin's name, which its functions are named after. */
export const PLATFORM = 'activepieces';

/** The commands the installer places in every sites folder. */
export const COMMANDS = ['cmd-activepieces-project.sh'];

/** The agents the installer places in the AI Agents folder. */
export const AGENTS = ['activepieces-builder', 'activepieces-tester'];

/** The skill the installer places in the AI Skills folder (a folder each, with its SKILL.md). */
export const SKILLS = ['activepieces-scenarios'];

/** The slash command the installer places in the AI Commands folder. */
export const AI_COMMANDS = ['activepieces-test'];

/** The prompts the installer places in the AI Prompts folder: whole launch commands for a new session. */
export const PROMPTS = ['activepieces-build-and-test', 'activepieces-scenarios-for-a-project'];

/** What the assistant is told about Activepieces in this workspace. */
export function assistantContext(): string {
  return [
    'Activepieces (a plugin, @webship.co/workspace-activepieces): its builder runs the Community Edition of Activepieces 0.94.0-hotfix.1 from',
    'its official image on GHCR by digest, with the project\'s PostgreSQL 17, with `bash cmd-activepieces-project.sh <name> --install` from a',
    'sites folder (dev, test, sandboxes, demos), at https://<name>.ddev.site. The first account, administrator@example.com, is the platform\'s',
    'admin, made at the first start, its password in <project>/.webship-activepieces/administrator-password. On DDEV Activepieces runs as a',
    'service of the project and DDEV\'s nginx sends the project\'s address to it; `--runtime docker` builds it on Docker Compose instead.',
    'Only the Community Edition is used: nothing of its commercial folders (packages/ee/, packages/server/api/src/app/ee/).',
    'Its database is the core\'s PostgreSQL: the row\'s Backup and Restore dump and load it. `bash cmd-tools-add-users.sh <name> activepieces`',
    'invites and signs up the member member@example.com (its password in .webship-activepieces/). `bash cmd-tools-testing.sh <name>` sets up',
    'webship-js with the step pack @webship-js/activepieces-steps: its steps sign in, build a flow in the builder (a webhook trigger, a',
    'Code step, Return Response), test a step and the whole flow, publish it, call its webhook, read the runs and the run log, make',
    'connections, and remove what a scenario made.',
    `For building or fixing an Activepieces project, hand over to the agent \`${AGENTS[0]}\`; for testing one, to \`${AGENTS[1]}\`.`,
    `The plugin also places the skill ${SKILLS.map((a) => `\`${a}\``).join(', ')} (the step pack's phrases) in ai-skills/,`,
    `the command ${AI_COMMANDS.map((a) => `\`/${a} <project>\``).join(', ')} in ai-commands/ and the prompts ${PROMPTS.map((a) => `\`${a}\``).join(' and ')} in ai-prompts/.`,
    'Never print or paste a password, an encryption key, a JWT secret or a session token.',
  ].join(' ');
}

export function register(api: PluginApi): void {
  api.addAssistantContext(assistantContext);
}
