#!/usr/bin/env bash

# workspace-name: Activepieces (automations, Community Edition)

# Installed by the Activepieces plugin (plugins.sh --install activepieces); __WORKSPACE__ is the workspace it was
# installed into.
#
# Run the Community Edition of Activepieces (0.94.0-hotfix.1) from its official image on GHCR, by digest, with the
# project's PostgreSQL 17. With --install its administrator (administrator@example.com) is made at the first start, its
# password in .webship-activepieces/administrator-password (0600). The workspace is container-based (DDEV by default,
# at https://<name>.ddev.site); --runtime docker builds it on Docker Compose instead.

# Bootstrap.
# Find the workspace tooling from this script, so a fresh clone needs no setup.
WORKSPACE_SCRIPTS="${WORKSPACE_SCRIPTS:-$(cd "$(dirname "${BASH_SOURCE[0]}")/../core/scripts" && pwd)}";
source ${WORKSPACE_SCRIPTS}/bootstrap.sh || exit 1 ;

# Load workspace settings.
eval $(parse_yaml ${WORKSPACE_CONFIG}/workspace.__WORKSPACE__.settings.yml);

# Distribution.
distribution_name="activepieces";
distribution_title="Activepieces";
distribution_webroot="";

ARGPARSE_DESCRIPTION="Build an ${distribution_title} project in __WORKSPACE__"
# The args file comes with the plugin: core/scripts/plugins/activepieces/ is where plugins.sh --install puts it.
source ${WORKSPACE_SCRIPTS}/plugins/activepieces/args/arg-activepieces.sh || exit 1 ;

shift $#;

activepieces_build ;
