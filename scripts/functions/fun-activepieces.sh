#!/usr/bin/env bash

# Activepieces for the Webship Workspace: run the Community Edition of an Activepieces release from its official image
# on GHCR, by digest, with the project's PostgreSQL, make its administrator, and wire the step pack for Activepieces
# into the testing setup of such a project.
#
# Placed by `plugins.sh --install activepieces` in core/scripts/plugins/activepieces/functions/, where bootstrap sources
# it after the core's own functions. Everything runs in containers:
#   on DDEV            the image as a service of the project's own (.ddev/docker-compose.activepieces.yaml: the app and
#                      its worker in one container), DDEV's PostgreSQL 17 as its database, and DDEV's nginx sending the
#                      project's address to it (the plugin's own nginx config);
#   on Docker Compose  the image as the runtime layer's generic stack (its web container), with the stack's PostgreSQL
#                      17; the image's own start as the server, on a port its user may take.
#
# Community Edition only (AP_EDITION=ce): nothing of packages/ee/ or packages/server/api/src/app/ee/ (commercial
# licence) is turned on. Telemetry is off.
#
# The administrator (administrator@example.com, the first account signed up, so the platform's admin) is made at the
# first start through the platform's own API by activepieces-accounts.py, its password read from
# .webship-activepieces/administrator-password (0600), never on a command line.
#
# The project's folder: .webship-activepieces/ (0700): activepieces.env (0600: the app's settings, its encryption key
# and JWT secret), administrator-password (0600), activepieces-accounts.py, line.
#
# Its database is PostgreSQL, the core's own: the row's Backup and Restore dump and load it as for any project. A
# project of this builder is recognised by its mark (.ddev/config.activepieces.yaml on DDEV, `platform: activepieces`
# in compose.yaml elsewhere), and these names are the ones the core's tools look for:
#   set_activepieces_users          none by default
#   add_activepieces_users          the member member@example.com, by invitation   (cmd-tools-add-users.sh <project> activepieces)
#   cancel_activepieces_users       that member removed
#   testing_configure_activepieces  the step pack in the testing stack             (cmd-tools-testing.sh <project>)
#   activepieces_is_project

readonly ACTIVEPIECES_STEPS_PACKAGE='@webship-js/activepieces-steps';
readonly ACTIVEPIECES_STEPS_VERSION='^2.0.1';

# The release the builder is proven with: the official image on GHCR, by digest. A newer one: put its name and digest
# here (and in the step pack's demo), and run its proofs (README).
readonly ACTIVEPIECES_LINE='0.94.0-hotfix.1';
readonly ACTIVEPIECES_IMAGE='ghcr.io/activepieces/activepieces@sha256:a5c27a6de7f3de4ba0192f43a0e6860f83254fb43b2bf5ab83965c44cc97d132';   # 0.94.0-hotfix.1
readonly ACTIVEPIECES_DATABASE='postgres:17';

# The app's port: 80 in its own container on DDEV (the image's default); off DDEV the stack runs the server as the
# host's user (www-data), which may not take a port under 1024.
readonly ACTIVEPIECES_PORT='80';
readonly ACTIVEPIECES_STACK_PORT='8080';
readonly ACTIVEPIECES_OWN='.webship-activepieces';
readonly ACTIVEPIECES_ADMIN='administrator@example.com';
readonly ACTIVEPIECES_MEMBER='member@example.com';
readonly ACTIVEPIECES_RUNTIMES='ddev docker';
# The containers' memory limits, through the core's runtime layer (rt_memory, core 1.0.60); a person's `memory:` in
# core/config/plugin.activepieces.settings.yml wins. The app and its worker start at about 1.3 GB and came to 2.6 GB
# with the first piece sync and the step pack's suite run twice; a 2 GB cap stopped them once, and a 1 GB cap stops
# them at the start (the server out of heap). PostgreSQL holds the metadata of some 780 pieces: it reached its 512 MB
# cap on the first sync, so 1 GB. On DDEV the suite's browser runs in DDEV's web container: a 512 MB cap killed it
# twice during one run, so 2 GB.
readonly ACTIVEPIECES_MEMORY='4g';
readonly ACTIVEPIECES_DB_MEMORY='1g';
readonly ACTIVEPIECES_MAIL_MEMORY='128m';
readonly ACTIVEPIECES_DDEV_WEB_MEMORY='2g';

# No default users.
function set_activepieces_users() {
  users=();
}

function activepieces_runtime() {
  if declare -f runtime_of > /dev/null ; then runtime_of ; else echo 'ddev' ; fi
}

function activepieces_url() {
  if declare -f rt_url > /dev/null ; then rt_url ; else echo "https://${PROJECT_NAME}.ddev.site" ; fi
}

function activepieces_is_project() {
  local project_path="$1";
  [ -f "${project_path}/.ddev/config.activepieces.yaml" ] && return 0 ;
  declare -f rt_is_platform > /dev/null && rt_is_platform "${project_path}" activepieces ;
}

function activepieces_plugin_dir() {
  echo "${WORKSPACE_SCRIPTS}/plugins/activepieces" ;
}

# A random value from Python's secrets, in hex.   activepieces_hex <bytes>
function activepieces_hex() {
  python3 -c 'import secrets, sys; print(secrets.token_hex(int(sys.argv[1])), end="")' "$1" ;
}

# The app's settings (0600), read by its image's own start: the Community Edition, the project's database (db/db/db,
# the core's), its address, its encryption key and JWT secret (made once, kept on later builds), its port.
#   activepieces_write_env <project folder> <address> <port>
function activepieces_write_env() {
  local project_path="$1" address="$2" port="$3" own ;
  own="${project_path}/${ACTIVEPIECES_OWN}" ;
  ( umask 077
    [ -s "${own}/encryption-key" ] || activepieces_hex 16 > "${own}/encryption-key" ;
    [ -s "${own}/jwt-secret" ] || activepieces_hex 32 > "${own}/jwt-secret" ;
    {
      echo "# The settings of the project's Activepieces, written by the Activepieces builder of the workspace; build again"
      echo "# rather than editing by hand."
      echo "AP_EDITION=ce"
      echo "AP_TELEMETRY_ENABLED=false"
      echo "AP_FRONTEND_URL=${address}"
      echo "AP_PORT=${port}"
      echo "AP_ENCRYPTION_KEY=$(cat "${own}/encryption-key")"
      echo "AP_JWT_SECRET=$(cat "${own}/jwt-secret")"
      echo "AP_DB_TYPE=POSTGRES"
      echo "AP_POSTGRES_HOST=db"
      echo "AP_POSTGRES_PORT=5432"
      echo "AP_POSTGRES_DATABASE=db"
      echo "AP_POSTGRES_USERNAME=db"
      echo "AP_POSTGRES_PASSWORD=db"
      # The queue in the app's memory: no Redis service to run.
      echo "AP_REDIS_TYPE=MEMORY"
      # One flow at a time (the default is 5): the machine is shared with other builds.
      echo "AP_WORKER_CONCURRENCY=1"
    } > "${own}/activepieces.env"
  ) ;
}

# The builder's own files: the administrator's password (made once, kept on later builds), the line, the accounts'
# script.
function activepieces_write_own() {
  local project_path="$1" own from ;
  own="${project_path}/${ACTIVEPIECES_OWN}" ; from="$(activepieces_plugin_dir)" ;
  mkdir -p -m 700 "${own}" && chmod 700 "${own}" || return 1 ;
  ( umask 077
    # The platform asks for a special character in a password: the "." of the prefix is one.
    [ -s "${own}/administrator-password" ] || python3 -c 'import secrets; print("Ws." + secrets.token_hex(12), end="")' > "${own}/administrator-password" ;
    printf '%s\n' "${ACTIVEPIECES_LINE}" > "${own}/line" ;
  ) || return 1 ;
  cp "${from}/activepieces-accounts.py" "${own}/" || return 1 ;
}

function activepieces_write_ddev_config() {
  local project_path="$1" ;
  mkdir -p "${project_path}/.ddev/nginx_full" || return 1 ;
  {
    echo "# Activepieces in this project: its official image as a service of the project's own, its database DDEV's"
    echo "# PostgreSQL, the project's address sent to it by DDEV's nginx (nginx_full/nginx-site.conf). Written by the"
    echo "# Activepieces builder of the workspace; build again rather than editing by hand."
    echo "services:"
    echo "  activepieces:"
    echo "    container_name: ddev-\${DDEV_SITENAME}-activepieces"
    echo "    image: ${ACTIVEPIECES_IMAGE}"
    echo "    restart: \"no\""
    echo "    env_file:"
    echo "      - ../${ACTIVEPIECES_OWN}/activepieces.env"
    # Only once PostgreSQL answers (DDEV's health check of db): started before it, the app exits at once, and DDEV's
    # nginx in front of it with it.
    echo "    depends_on:"
    echo "      db:"
    echo "        condition: service_healthy"
    echo "    labels:"
    echo "      com.ddev.site-name: \${DDEV_SITENAME}"
    echo "      com.ddev.approot: \${DDEV_APPROOT}"
  } > "${project_path}/.ddev/docker-compose.activepieces.yaml" ;
  {
    echo "# Activepieces in this project (docker-compose.activepieces.yaml). Written by the Activepieces builder of the workspace."
    echo "webimage_extra_packages: []"
  } > "${project_path}/.ddev/config.activepieces.yaml" ;
  cat > "${project_path}/.ddev/nginx_full/nginx-site.conf" <<NGINX
# The project's address sent to Activepieces (the service activepieces, port ${ACTIVEPIECES_PORT}). Written by the
# Activepieces builder of the workspace (not by DDEV: no generated mark, so DDEV keeps it); build again rather than
# editing by hand.
server {
    listen 80 default_server;
    listen 443 ssl default_server;

    ssl_certificate /etc/ssl/certs/master.crt;
    ssl_certificate_key /etc/ssl/certs/master.key;

    include /etc/nginx/monitoring.conf;

    client_max_body_size 50m;
    error_log /dev/stdout info;
    access_log /var/log/nginx/access.log;

    # DDEV's router ends TLS and comes here over plain http: the scheme the app is told is the router's own
    # (X-Forwarded-Proto), else this server's.
    set \$forwarded_proto \$scheme;
    if (\$http_x_forwarded_proto) {
        set \$forwarded_proto \$http_x_forwarded_proto;
    }

    location / {
        proxy_pass http://activepieces:${ACTIVEPIECES_PORT};
        proxy_http_version 1.1;
        # The builder's live updates go over a WebSocket.
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host \$host;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$forwarded_proto;
        proxy_set_header X-Forwarded-Host \$host;
        proxy_read_timeout 300s;
        proxy_buffering off;
    }

    include /etc/nginx/common.d/*.conf;
    include /mnt/ddev_config/nginx/*.conf;
}
NGINX
}

function activepieces_runtime_config() {
  rt_claim activepieces || return 1 ;
  rt_stack image "${ACTIVEPIECES_IMAGE}" || return 1 ;
  # The stack runs its server as the host's user (www-data), and the image's own user is root: what the app writes in
  # its folder (the pieces it loads in cache/, the in-memory queue's redis-binaries/, anything new at the top) is
  # given to that user at the build. Only these, not the whole folder: a chown -R of node_modules doubles the image.
  printf '%s\n' "# Where Activepieces writes in its own folder, for the stack's user." \
    "RUN mkdir -p /usr/src/app/cache /usr/src/app/redis-binaries && chown www-data:www-data /usr/src/app && chown -R www-data:www-data /usr/src/app/cache /usr/src/app/redis-binaries" \
    "# The image's entrypoint (tini, then ./docker-entrypoint.sh from /usr/src/app) would run before the stack's own" \
    "# start, in the project's folder where that script is not: tini alone stays, to reap; the stack starts the rest." \
    'ENTRYPOINT ["tini", "--"]' \
    "# The image's health check asks the app on \${AP_PORT:-80}: the port the stack serves on, so it asks the right one." \
    "ENV AP_PORT=${ACTIVEPIECES_STACK_PORT}" \
    "# Its first start runs the migrations and loads the pieces: past the image's 60-second start period on a CI runner," \
    "# where the stack's start then gave up on an unhealthy container. The same check, with ten minutes to start." \
    'HEALTHCHECK --interval=10s --timeout=5s --start-period=600s --retries=5 CMD curl -fsS "http://localhost:${AP_PORT:-80}/api/v1/health" || exit 1' \
    | rt_web_build activepieces || return 1 ;
  rt_serve "${ACTIVEPIECES_STACK_PORT}" "$(activepieces_serve_line)" ;
}

# The command the web container runs off DDEV, from the project's root in it: the image's own start, its settings
# from the project's file.
function activepieces_serve_line() {
  echo "set -a ; . ./${ACTIVEPIECES_OWN}/activepieces.env ; set +a ; cd /usr/src/app && exec ./docker-entrypoint.sh" ;
}

# The containers' memory limits (rt_memory, webship/workspace#1044): the app's (the service activepieces on DDEV, the
# stack's web container elsewhere), the database's and, off DDEV, the stack's mail catcher's.
function activepieces_memory() {
  if [ "${1:-ddev}" = ddev ] ; then
    rt_memory activepieces "${ACTIVEPIECES_MEMORY}" || return 1 ;
    # DDEV's web container: its nginx sending the address to the app, and DDEV's own services.
    rt_memory web "${ACTIVEPIECES_DDEV_WEB_MEMORY}" || return 1 ;
  else
    rt_memory web "${ACTIVEPIECES_MEMORY}" || return 1 ;
  fi
  rt_memory db "${ACTIVEPIECES_DB_MEMORY}" || return 1 ;
  [ "${1:-ddev}" = ddev ] || rt_memory mail "${ACTIVEPIECES_MAIL_MEMORY}" ;
}

# The plugin's accounts script against the project's address (activepieces-accounts.py): passwords from files.
#   activepieces_accounts <project folder> <admin|member|remove> <email> [<password file>]
function activepieces_accounts() {
  local project_path="$1" what="$2" email="$3" file="${4:-}" url own ;
  own="${project_path}/${ACTIVEPIECES_OWN}" ;
  url="$(cd "${project_path}" && PROJECT_NAME="$(basename "${project_path}")" activepieces_url)" ;
  case "${what}" in
    admin)  python3 "${own}/activepieces-accounts.py" "${url}" admin "${email}" "${file}" ;;
    member) python3 "${own}/activepieces-accounts.py" "${url}" member "${email}" "${file}" "${ACTIVEPIECES_ADMIN}" "${own}/administrator-password" ;;
    remove) python3 "${own}/activepieces-accounts.py" "${url}" remove "${email}" "${ACTIVEPIECES_ADMIN}" "${own}/administrator-password" ;;
  esac
}

# The app answers its flags, from this machine; with a number of seconds, curl asks again every five seconds until
# it answers, for up to that long.   activepieces_healthy <project folder> [<seconds>]
function activepieces_healthy() {
  local project_path="$1" limit="${2:-}" url ;
  url="$(cd "${project_path}" && PROJECT_NAME="$(basename "${project_path}")" activepieces_url)" ;
  if [ -n "${limit}" ] ; then
    curl -kfsS -o /dev/null --retry "${limit}" --retry-delay 5 --retry-all-errors --retry-max-time "${limit}" --max-time 10 \
      "${url}/api/v1/flags" < /dev/null > /dev/null 2>&1 ;
    return $? ;
  fi
  [ "$(curl -ks -o /dev/null -w '%{http_code}' --max-time 10 "${url}/api/v1/flags")" = 200 ] ;
}

# Wait for the app to answer its flags (its first start runs its migrations): curl asks again every five seconds until
# it answers, for up to plugin_activepieces_wait seconds (core/config/plugin.activepieces.settings.yml, 600 by
# default).
function activepieces_wait() {
  local project_path="$1" limit="${plugin_activepieces_wait:-600}" ;
  [[ "${limit}" =~ ^[1-9][0-9]*$ ]] || limit=600 ;
  activepieces_healthy "${project_path}" "${limit}" && return 0 ;
  echo "Activepieces does not answer within ${limit} s." ;
  return 1 ;
}

function activepieces_build() {
  trim_project_name ;
  local base_url runtime port ;
  runtime="$(activepieces_runtime)" ;
  if [ "${RUNTIME:-_none_}" != '_none_' ] && [ "${RUNTIME}" != "${runtime}" ] ; then
    echo "--runtime ${RUNTIME} needs a Webship Workspace with the container runtimes (webship/workspace#694): update the workspace, or build on DDEV." ;
    exit 1 ;
  fi
  case " ${ACTIVEPIECES_RUNTIMES} " in
    *" ${runtime} "*) ;;
    *) echo "Activepieces builds on DDEV and Docker Compose for now (--runtime ddev or docker), not on ${runtime}: that runtime is not proven for it yet. Nothing was changed." ; exit 1 ;;
  esac
  if ! declare -F rt_memory > /dev/null ; then
    echo "Activepieces' containers are capped through the core's runtime layer (webship/workspace#1044): it needs Webship Workspace 1.0.60 or newer. Update the workspace. Nothing was changed." ;
    exit 1 ;
  fi
  if [ ${#PROJECT_NAME} -gt 40 ] || ! [[ "${PROJECT_NAME}" =~ ^[a-z0-9][a-z0-9-]*$ ]] ; then
    echo "The project name ${PROJECT_NAME} must be small letters, digits and dashes (its address and its containers take it). Nothing was changed." ;
    exit 1 ;
  fi
  local project_path="${WORKSPACE_ROOT}/${doc_name}/${PROJECT_NAME}" ;

  cd ${WORKSPACE_ROOT}/${doc_name} || exit 1 ;
  activepieces_ddev_locked drop_database ;
  rm -rf "${PROJECT_NAME:?}" ;
  mkdir -p "${PROJECT_NAME}" ;
  cd "${project_path}" || exit 1 ;

  if [ "${runtime}" == 'ddev' ] ; then
    activepieces_ddev_locked ddev config --project-type=php --docroot="" --database="${ACTIVEPIECES_DATABASE}" --project-name=${PROJECT_NAME} --auto < /dev/null || exit 1 ;
    port="${ACTIVEPIECES_PORT}" ;
  else
    activepieces_ddev_locked ddev config --project-type=generic --webserver-type=generic --docroot="" --database="${ACTIVEPIECES_DATABASE}" --project-name=${PROJECT_NAME} --auto < /dev/null || exit 1 ;
    port="${ACTIVEPIECES_STACK_PORT}" ;
  fi
  activepieces_write_own "${project_path}" || { echo "Activepieces' own files could not be written." ; exit 1 ; } ;
  if [ "${runtime}" == 'ddev' ] ; then
    activepieces_write_ddev_config "${project_path}" || exit 1 ;
  else
    activepieces_runtime_config || { echo "Activepieces' stack could not be written through the runtime layer." ; exit 1 ; } ;
  fi
  base_url="$(activepieces_url)" ;
  activepieces_write_env "${project_path}" "${base_url}" "${port}" || { echo "Activepieces' settings could not be written." ; exit 1 ; } ;
  activepieces_memory "${runtime}" || { echo "Activepieces' memory limits could not be written through the runtime layer." ; exit 1 ; } ;

  if [ "${INSTALL}" == 'yes' ] ; then
    echo "Starting the project: the Community Edition of Activepieces ${ACTIVEPIECES_LINE} with PostgreSQL 17${runtime:+ on ${runtime}}; its first start runs its migrations, then fetches the pieces' metadata in the background (some minutes)." ;
    activepieces_ddev_locked ddev_up start -y < /dev/null || exit 1 ;
    activepieces_wait "${project_path}" || exit 1 ;
    activepieces_accounts "${project_path}" admin "${ACTIVEPIECES_ADMIN}" "${project_path}/${ACTIVEPIECES_OWN}/administrator-password" > /dev/null \
      || { echo "Activepieces' administrator could not be made." ; exit 1 ; } ;
    echo "${doc_name} ${PROJECT_NAME} is served: the Community Edition of Activepieces ${ACTIVEPIECES_LINE}." ;
    echo "Go to ${base_url}   (sign in as ${ACTIVEPIECES_ADMIN}; its password is in ${ACTIVEPIECES_OWN}/administrator-password)" ;
  else
    echo "${doc_name} ${PROJECT_NAME} is ready: Activepieces ${ACTIVEPIECES_LINE}, at ${base_url} once started; build with --install to make its administrator." ;
  fi
  [ "${LAUNCH}" == 'yes' ] && ddev launch ;
  cd ${WORKSPACE_ROOT}/${doc_name};
}

function add_activepieces_users() {
  local project_path="${WORKSPACE_ROOT}/${doc_name}/${PROJECT_NAME}" own ;
  own="${project_path}/${ACTIVEPIECES_OWN}" ;
  ( umask 077 ; [ -s "${own}/member-password" ] || python3 -c 'import secrets; print("Ws." + secrets.token_hex(12), end="")' > "${own}/member-password" ) || return 1 ;
  activepieces_accounts "${project_path}" member "${ACTIVEPIECES_MEMBER}" "${own}/member-password" > /dev/null \
    || { echo "  The member ${ACTIVEPIECES_MEMBER} could not be made." ; return 1 ; } ;
  echo "  The member ${ACTIVEPIECES_MEMBER} is made; its password is in ${ACTIVEPIECES_OWN}/member-password." ;
}

function cancel_activepieces_users() {
  local project_path="${WORKSPACE_ROOT}/${doc_name}/${PROJECT_NAME}" ;
  activepieces_accounts "${project_path}" remove "${ACTIVEPIECES_MEMBER}" > /dev/null \
    || { echo "  The member ${ACTIVEPIECES_MEMBER} could not be removed." ; return 1 ; } ;
  rm -f "${project_path}/${ACTIVEPIECES_OWN}/member-password" ;
  echo "  The member ${ACTIVEPIECES_MEMBER} is removed." ;
}

# ---------------------------------------------------------------------------------------------------------------------
# The step pack in the testing stack
# ---------------------------------------------------------------------------------------------------------------------

# The step pack in the testing stack of a project of this builder: the pack in package.json, its step definitions in
# cucumber.js after webship-js's own, the project's address where the scaffold has its placeholder, and its accounts:
# the administrator and the member, their passwords read at the run from the project's files (or ADMINISTRATOR_PASSWORD
# and MEMBER_PASSWORD), never written into cucumber.js. Every part is skipped when it is already done.
function testing_configure_activepieces() {
  local project_path="$1" address ;
  activepieces_is_project "${project_path}" || return 0 ;
  if [ ! -f "${project_path}/cucumber.js" ] || [ ! -f "${project_path}/package.json" ] ; then
    echo "  Activepieces: cucumber.js is not here yet — run the testing setup again once webship-js is scaffolded." ;
    return 1 ;
  fi
  address="$(cd "${project_path}" && PROJECT_NAME="${PROJECT_NAME:-$(basename "${project_path}")}" activepieces_url)" ;
  echo "Adding the step pack for Activepieces (${ACTIVEPIECES_STEPS_PACKAGE} ${ACTIVEPIECES_STEPS_VERSION}).";
  python3 - "${project_path}" "${ACTIVEPIECES_STEPS_PACKAGE}" "${ACTIVEPIECES_STEPS_VERSION}" "${address}" "${ACTIVEPIECES_OWN}" "${ACTIVEPIECES_ADMIN}" "${ACTIVEPIECES_MEMBER}" <<'PYEOF' || return 1
import json, re, sys

project, pack, version, address, own, admin, member = sys.argv[1:8]

pkg_file = project + '/package.json'
pkg = json.load(open(pkg_file))
if pack not in pkg.get('dependencies', {}) and pack not in pkg.get('devDependencies', {}):
    pkg.setdefault('devDependencies', {})[pack] = version
    open(pkg_file, 'w').write(json.dumps(pkg, indent=2) + '\n')
    print('  package.json: %s %s' % (pack, version))

cucumber_file = project + '/cucumber.js'
src = open(cucumber_file).read()
before = src

if ('node_modules/%s/' % pack) not in src:
    entry = "'node_modules/%s/tests/step-definitions/*.js'," % pack
    core = re.search(r"^([ \t]*)'node_modules/webship-js/tests/step-definitions/[^']*',.*$", src, re.M)
    opening = re.search(r"^([ \t]*)require:[ \t]*\[[ \t]*$", src, re.M)
    if core:
        src = src[:core.end()] + '\n' + core.group(1) + entry + src[core.end():]
    elif opening:
        src = src[:opening.end()] + '\n' + opening.group(1) + '  ' + entry + src[opening.end():]
    else:
        sys.exit("  cucumber.js has no require list this can add to. Add this line to it:\n    " + entry)
    print('  cucumber.js: the step definitions of %s' % pack)

wp = re.search(r"^([ \t]*)worldParameters:[ \t]*\{[ \t]*$", src, re.M)
if wp and not re.search(r"^\s*users:\s*\{", src, re.M):
    indent = wp.group(1) + '  '
    def account(handle, email):
        return ["  %s: {" % handle,
                "    email: %s," % json.dumps(email),
                "    password: process.env.%s_PASSWORD || activepiecesSecret('%s-password')," % (handle.upper(), handle),
                "  },"]
    lines = ["// Activepieces: its accounts; their passwords read at the run from the project's files, never written here.",
             "users: {"] + account('administrator', admin) + account('member', member) + ["},"]
    src = src[:wp.end()] + '\n' + '\n'.join(indent + l for l in lines) + src[wp.end():]
    helper = ("// A password of the project's Activepieces, from its file (0600); none when the file is not there.\n"
              "const activepiecesSecret = (name) => { try { return require('fs').readFileSync(require('path').join(__dirname, '%s', name), 'utf8').trim(); } catch (e) { return undefined; } };\n\n" % own)
    exports = re.search(r"^module\.exports\s*=", src, re.M)
    src = src[:exports.start()] + helper + src[exports.start():] if exports else helper + src
    print("  cucumber.js: the accounts and the files of their passwords")

placeholder = "process.env.LAUNCH_URL || 'http://localhost:8080'"
if address and placeholder in src:
    src = src.replace(placeholder, "process.env.LAUNCH_URL || '%s'" % address)
    print('  cucumber.js: the address of the platform (%s)' % address)

if src != before:
    open(cucumber_file, 'w').write(src)
PYEOF
  local feature="$(activepieces_plugin_dir)/site.feature" ;
  if [ -f "${feature}" ] && [ ! -f "${project_path}/tests/features/site.feature" ] ; then
    mkdir -p "${project_path}/tests/features" && cp "${feature}" "${project_path}/tests/features/site.feature" && echo "  tests/features/site.feature: a first feature" ;
  fi
}

# One ddev config, start, restart or delete at a time on this machine: each one can recreate DDEV's shared router,
# and two at once can leave it removed, taking every *.ddev.site address down. The lock is the one the dashboard and
# the core's ddev wrapper hold (WORKSPACE_DDEV_LOCK names another file); a caller that holds it already says so with
# DDEV_ROUTER_LOCK_HELD, and then it is not taken again. The wait for it is plugin_activepieces_lock_wait seconds
# (core/config/plugin.activepieces.settings.yml, 1800 by default). With no flock on the machine the command runs as before.
function activepieces_ddev_locked() {
  local lock="${WORKSPACE_DDEV_LOCK:-${WORKSPACE_ROOT}/.ddev-router.lock}" wait="${plugin_activepieces_lock_wait:-1800}" fd rc ;
  [[ "${wait}" =~ ^[0-9]+$ ]] || wait=1800 ;
  if [ -n "${DDEV_ROUTER_LOCK_HELD:-}" ] || ! command -v flock > /dev/null 2>&1 || ! { exec {fd}>> "${lock}" ; } 2> /dev/null ; then
    "$@" ;
    return $? ;
  fi
  if ! flock -x -n "${fd}" ; then
    echo "Waiting for another ddev config or start on this machine to finish (${lock})." ;
    if ! flock -x -w "${wait}" "${fd}" ; then
      exec {fd}>&- ;
      echo "The ddev lock ${lock} was not free after ${wait} s." ;
      return 1 ;
    fi
  fi
  ( exec {fd}>&- ; export DDEV_ROUTER_LOCK_HELD=1 ; "$@" ) ;
  rc=$? ;
  exec {fd}>&- ;
  return ${rc} ;
}
