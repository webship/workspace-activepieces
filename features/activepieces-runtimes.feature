Feature: An Activepieces project on Docker Compose
  The builder builds on DDEV by default, and with --runtime docker on Docker Compose. A project built there has the row
  a DDEV project has: its state, its own address and the runtime's menu, and Activepieces serves it from its official
  image on GHCR.

  # Each scenario drives a real project of that runtime, built with cmd-activepieces-project.sh --runtime: the first
  # running one the workspace holds. Without one it is skipped, with the reason. In the plugin's CI the Docker Compose
  # project is the one the manifest's featuresSite builds: ci-activepieces.

  @needs-runtime-docker @needs-platform-activepieces
  Scenario: An Activepieces project built on Docker Compose runs at its own address, with the DOCKER menu
    Given I am on the folder of the "docker" site
     Then the row of the "docker" site should show "Running"
      And the row of the "docker" site should link to the address of its runtime
      And the address of the "docker" site should answer
      And the row of the "docker" site should carry the "DOCKER" menu and no DDEV menu

  # The platform's flags, which it answers without an account.
  @needs-runtime-docker @needs-platform-activepieces
  Scenario: Activepieces on Docker Compose answers its flags
    Given I am on the folder of the "docker" site
     When I open "/api/v1/flags" on the "docker" site
     Then "body" should contain text "EDITION" within 60 seconds
