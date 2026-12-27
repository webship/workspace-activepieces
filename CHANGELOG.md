# Changelog

All notable changes on the `1.0.x` branch of `@webship.co/workspace-activepieces`, newest first.
The format follows [Keep a Changelog 1.1.0](https://keepachangelog.com/en/1.1.0/), and the project uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

## [1.0.4] - 2026-12-27

### Fixed

- The builder takes the machine's ddev lock around `ddev config`, `ddev start` and the delete before a build; the app
  starts only once PostgreSQL is healthy; the wait for the app is curl asking again, `wait` and `lock_wait` in the
  plugin's settings file; the worker runs one flow at a time (#13).

## [1.0.3] - 2026-12-17

### Changed

- The README: a Links block under the title and one Install section (#11).
- The README gets a "Users and roles" section: each test user with its real role on the platform.

## [1.0.2] - 2026-12-12

### Added

- A Sponsor section in the README and a funding link in package.json (#9).

## [1.0.0] - 2026-12-10

### Added

- feat: [#1](https://github.com/webship/workspace-activepieces/issues/1) Add the Activepieces plugin: the builder on DDEV and Docker, the accounts, the step pack in the testing setup and its AI items ([#2](https://github.com/webship/workspace-activepieces/pull/2))

### Fixed

- fix: [#3](https://github.com/webship/workspace-activepieces/issues/3) Docker Compose: give the platform's first start ten minutes before its health check counts ([#4](https://github.com/webship/workspace-activepieces/pull/4))

[Unreleased]: https://github.com/webship/workspace-activepieces/compare/v1.0.0...1.0.x
[1.0.0]: https://github.com/webship/workspace-activepieces/releases/tag/v1.0.0
