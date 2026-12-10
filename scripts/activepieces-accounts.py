#!/usr/bin/env python3
# The accounts of a project's Activepieces, through its own API (the Community Edition): the administrator (the first
# account signed up), a member (invited by the administrator, the invitation accepted, then signed up), and a member
# removed. Passwords are read from files (0600), never taken on a command line, and never printed.
#
#   activepieces-accounts.py <address> admin  <email> <password file>
#   activepieces-accounts.py <address> member <email> <password file> <administrator's email> <administrator's password file>
#   activepieces-accounts.py <address> remove <email> <administrator's email> <administrator's password file>
#
# Prints one line, "made <email>", "there <email>" or "removed <email>", and exits 0; else says why and exits 1.

import json
import ssl
import sys
import urllib.error
import urllib.request

# A project's address on DDEV is https with DDEV's own certificate: the calls go to this machine's project only.
CONTEXT = ssl.create_default_context()
CONTEXT.check_hostname = False
CONTEXT.verify_mode = ssl.CERT_NONE


def call(address, method, path, data=None, token=None):
    headers = {}
    if data is not None:
        headers['content-type'] = 'application/json'
    if token:
        headers['authorization'] = 'Bearer ' + token
    body = json.dumps(data).encode() if data is not None else None
    request = urllib.request.Request(address + path, method=method, data=body, headers=headers)
    try:
        with urllib.request.urlopen(request, timeout=60, context=CONTEXT) as response:
            raw = response.read()
            return response.status, (json.loads(raw) if raw else {})
    except urllib.error.HTTPError as error:
        return error.code, {}
    except (urllib.error.URLError, OSError) as error:
        sys.exit('Activepieces does not answer at %s: %s' % (address, error))


def secret(path):
    with open(path) as handle:
        return handle.read().strip()


def person(email, password, first):
    return {'firstName': first, 'lastName': 'Workspace', 'email': email, 'password': password,
            'trackEvents': False, 'newsLetter': False}


def sign_in(address, email, password):
    status, answer = call(address, 'POST', '/api/v1/authentication/sign-in', {'email': email, 'password': password})
    return answer.get('token') if status == 200 else None


def main(argv):
    if len(argv) < 4:
        sys.exit('Usage: activepieces-accounts.py <address> admin|member|remove <email> …')
    address, what, email = argv[1].rstrip('/'), argv[2], argv[3]
    if what == 'admin':
        password = secret(argv[4])
        if sign_in(address, email, password):
            print('there ' + email)
            return
        status, _ = call(address, 'POST', '/api/v1/authentication/sign-up', person(email, password, 'Administrator'))
        if status != 200:
            sys.exit('The administrator %s was not made: the platform answered %s.' % (email, status))
        print('made ' + email)
        return
    admin_token = sign_in(address, argv[-2], secret(argv[-1]))
    if not admin_token:
        sys.exit('The administrator %s could not sign in.' % argv[-2])
    if what == 'member':
        password = secret(argv[4])
        if sign_in(address, email, password):
            print('there ' + email)
            return
        status, invitation = call(address, 'POST', '/api/v1/user-invitations',
                                  {'type': 'PLATFORM', 'email': email, 'platformRole': 'MEMBER'}, admin_token)
        link = invitation.get('link', '')
        if status not in (200, 201) or 'token=' not in link:
            sys.exit('The member %s was not invited: the platform answered %s.' % (email, status))
        token = link.split('token=', 1)[1].split('&', 1)[0]
        call(address, 'POST', '/api/v1/user-invitations/accept', {'invitationToken': token})
        status, _ = call(address, 'POST', '/api/v1/authentication/sign-up', person(email, password, 'Member'))
        if status != 200:
            sys.exit('The member %s was not made: the platform answered %s.' % (email, status))
        print('made ' + email)
        return
    if what == 'remove':
        status, users = call(address, 'GET', '/api/v1/users?limit=1000', None, admin_token)
        ids = [user['id'] for user in users.get('data', []) if user.get('email') == email]
        for user_id in ids:
            status, _ = call(address, 'DELETE', '/api/v1/users/' + user_id, None, admin_token)
            if status not in (200, 204):
                sys.exit('The account %s was not removed: the platform answered %s.' % (email, status))
        print('removed ' + email)
        return
    sys.exit('Unknown: ' + what)


if __name__ == '__main__':
    main(sys.argv)
