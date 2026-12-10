---
name: activepieces-scenarios
description: The phrases of the step pack for Activepieces (@webship-js/activepieces-steps) for webship-js scenarios of an Activepieces project built in the container-based Webship Workspace (DDEV by default) with cmd-activepieces-project.sh — signing in and up, a flow built in the builder (a trigger, actions, a Code step, a JSON body), a step and the whole flow tested, publishing, the webhook's answer, the automations list, runs and the run log, connections, the platform's users. Use when writing or fixing a feature for such a project, or when a step about the automations platform does not match.
---

# Scenarios for an Activepieces project

A person builds a flow from a trigger and steps, tests each step before publishing, publishes it, and reads its runs
when something goes wrong. The pack's phrases say "the automations platform", a flow, a step, a run or a connection,
never the platform's name. The workspace is container-based (DDEV by default). The pack's own features are its
examples: `examples/builder.feature` (a webhook flow that doubles a value, built, tested, published and called),
`examples/runs.feature` (a flow imported, called, its run and its log read) and `examples/connections.feature` (a
connection made, renamed and deleted, and one refused).

## The book

For any automated functional testing in this work (a Gherkin feature, a step definition, choosing a
step, a test run and its failures), read the book *Automated Functional Testing Recipes* first.

- **Where.** Use the first that exists: `.claude/automated-functional-testing-recipes/` in the project,
  `~/.claude/automated-functional-testing-recipes/` (installed by webship/webship-js-ai-agent,
  webship/webship-js-skills or webship/ai-agents), or
  https://github.com/webship/webship-js-ai-agent/tree/2.0.x/automated-functional-testing-recipes
- **How.** Its `README.md` first, then the chapter that matches the task (one file per chapter,
  named by its subject), not the single complete file.
- **Which wins.** The installed webship-js package and the step pack are the source of truth for
  step phrasing. When they differ from the book, follow them and say so.
- **For Activepieces.** Start with `ch27-testing-spa.md` (the builder is a single-page app), `ch07-waiting-dynamic-content.md`
  (a step test, a flow test and a run end later), `ch10-authentication-authorization.md` (the accounts, Platform Admin
  closed to a member) and `ch44-javascript-and-friendly-errors.md` (the browser errors a page logs).

## Keeping a suite green

- The accounts are named by a handle: `administrator` (the platform's admin) and `member` (made by
  `cmd-tools-add-users.sh <project> activepieces`). Their passwords are read at the run from the project's files;
  never write a password into a feature.
- Every flow and connection a scenario makes is removed at its end. A run stays: it belongs to the platform's history.
- Name a step by its number on the canvas: 1 is the trigger, then 2, 3, … in order. Data of an earlier step is
  written as the builder writes it: `{{trigger['output']['queryParams']['value']}}`, `{{step_1['output']['doubled']}}`.
- Name a piece and its trigger or action as the picker shows them: "Catch Webhook" of "Webhook", "Code" of "Code",
  "Return Response" of "Webhook". The pieces' metadata comes some minutes after a first start.
- A flow a scenario needs but does not test is imported from the file the platform's "Export" writes:
  `Given the flow "<name>" is imported from "<file>" and published`.
- Give a test connection a made-up value: the scenario's words are in the reports.

## The phrases

38 step definitions; each has five examples in its JSDoc block.

### `activepieces-session.steps.js` (9)

- `Given I am signed in to the automations platform as "<handle>"`
- `When I sign in to the automations platform through its form as "<handle>"`
- `When I try to sign in to the automations platform as "<handle>" with a wrong password`
- `Then the sign-in form should refuse it with "<message>"`
- `When I sign out of the automations platform`
- `Then I should be signed out of the automations platform`
- `When I try to sign up to the automations platform as "<email>" with the password "<password>"`
- `Then the sign-up form should refuse it with "<message>"`
- `Then the sign-up form should have sent nothing`

### `activepieces-builder.steps.js` (13)

- `When I create a flow named "<name>"`
- `When I choose the "<trigger>" trigger of "<piece>"`
- `When I add the "<action>" action of "<piece>" after step <n>`
- `When I give the step the input "<key>" with "<value>"`
- `When I set the code of the step to:` (a doc string)
- `When I set the JSON body of the step to:` (a doc string)
- `When I test the trigger with a call that has "<key>" "<value>"`
- `When I test the step`
- `Then the step test should succeed with "<key>" "<value>"`
- `When I test the whole flow`
- `Then the flow test should end with "Run Succeeded"` / `"Run Failed"`
- `When I publish the flow`
- `Then a call to the flow's webhook with "<key>" "<value>" should answer "<key>" "<value>"`

A step is named by its number on the canvas: 1 is the trigger, then 2, 3, … in order.

### `activepieces-lists.steps.js` (16)

- `Given the flow "<name>" is imported from "<file>" and published`
- `When I call the webhook of the flow "<name>" with "<key>" "<value>"`
- `Then the automations list should show the flow "<name>"` / `should not show`
- `When I rename the flow "<name>" to "<new name>"`
- `When I delete the flow "<name>"`
- `Then the latest run of the flow "<name>" should be "<status>"`
- `When I open the latest run of the flow "<name>"`
- `Then the run log should say "Run Succeeded"` / `"Run Failed"`
- `Then step <n> of the run log should show "<key>" "<value>"`
- `When I create a "<piece>" connection named "<name>" with the "<field>" "<value>"`
- `Then saving a "<piece>" connection named "<name>" without its "<field>" should be refused`
- `Then the connections page should show "<name>"` / `should not show`
- `When I rename the connection "<name>" to "<new name>"`
- `When I delete the connection "<name>"`
- `Then the platform's users should list "<email>" as "<role>"`
- `Then the platform admin should be closed to me`
