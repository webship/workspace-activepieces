# Stand-ins for the commands the Activepieces plugin's functions run, for its tests: ddev and the core's helpers, each
# call written to $LOG. Nothing here reaches a container or the network (the tests stand in for activepieces_healthy
# and activepieces_accounts where a build needs them).
#   FAIL   start: the project does not start

trim_project_name() { :; }
drop_database() { echo "drop_database" >> "${LOG}" ; }
ddev_up() { ddev "$@" ; }

ddev() {
  echo "ddev $*" >> "${LOG}" ;
  [ "$1" = start ] && [ "${FAIL:-}" = start ] && return 1 ;
  return 0 ;
}
rt_memory() { echo "rt_memory $*" >> "${LOG}" ; }
