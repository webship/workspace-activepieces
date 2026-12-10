#!/usr/bin/env bash

argparse "$@" <<ARGEOF || exit 1
parser.add_argument('PROJECT_NAME',
                    help='The name of the project: its folder, and its project on the container runtime.')
parser.add_argument('--runtime',
                    dest='RUNTIME',
                    default="_none_",
                    choices=['ddev', 'docker'],
                    help='The container runtime to build on: ddev (the default, or container.runtime of settings.yml) or docker (Docker Compose).')
parser.add_argument('-i', '--install',
                    action='store_true',
                    default=False,
                    help="Start Activepieces (its first start runs its migrations), wait for it to answer and make its administrator.")
parser.add_argument('-l', '--launch',
                    action='store_true',
                    default=False,
                    help='Open its address in a browser when it is ready.')
ARGEOF
