"""Verify session rotation, password changes and staff controls on a new user."""
import uuid
import time
from banklib import api, ok, rows
from verify import login


def main():
    suffix = uuid.uuid4().hex[:10]
    email = f'identity-{suffix}@example.test'
    password = 'Identity@123'
    body = {'email': email, 'password': password, 'fullName': 'Kiểm thử phiên', 'phone': '0901234567'}
    user = ok('POST', '/auth/register', body)
    assert user['role'] == 'CUSTOMER'
    assert api('POST', '/auth/register', body)[0] == 409
    assert api('POST', '/auth/register', {**body, 'email': 'extra-' + email, 'role': 'STAFF'})[0] == 400
    assert api('POST', '/auth/register', {**body, 'email': 'short-' + email, 'password': 'short'})[0] == 400
    hashes = rows('identity_db', f"SELECT password_hash FROM users WHERE id='{user['id']}'")
    assert hashes[0]['password_hash'].startswith(('$2a$', '$2b$'))
    staff = login('staff@minibank.local', 'Staff@123')
    # Keep the same normalized request while a previous verification run's
    # rate-limit window expires, without spending extra login attempts.
    deadline = time.monotonic() + 70
    while True:
        status, pair, _ = api('POST', '/auth/login', {'email': ' ' + email.upper() + ' ', 'password': password})
        if status != 429 or time.monotonic() >= deadline:
            break
        time.sleep(5)
    assert status == 200, (status, pair)
    assert pair['expiresIn'] == 900
    old_refresh = pair['refreshToken']
    pair = ok('POST', '/auth/refresh', {'refreshToken': old_refresh})
    assert pair['refreshToken'] != old_refresh
    assert api('POST', '/auth/refresh', {'refreshToken': old_refresh})[1]['code'] == 'SESSION_EXPIRED'
    token = pair['accessToken']
    profile = ok('PATCH', '/users/me', {'phone': '0912345678'}, token)
    assert profile['phone'] == '0912345678'
    assert api('PATCH', '/users/me', {'email': 'changed-' + email}, token)[0] == 400
    assert api('POST', '/auth/change-password', {'currentPassword': 'wrong', 'newPassword': 'NewIdentity@123'}, token)[1]['code'] == 'INVALID_PASSWORD'
    assert api('POST', '/auth/change-password', {'currentPassword': password, 'newPassword': password}, token)[0] == 400
    previous = pair['refreshToken']
    pair = ok('POST', '/auth/change-password', {'currentPassword': password, 'newPassword': 'NewIdentity@123'}, token)
    assert api('POST', '/auth/refresh', {'refreshToken': previous})[1]['code'] == 'SESSION_EXPIRED'
    results = ok('GET', '/users?q=' + email, token=staff)
    assert any(item['id'] == user['id'] for item in results['items'])
    ok('PATCH', '/users/' + user['id'] + '/status', {'status': 'DISABLED'}, staff)
    assert api('POST', '/auth/refresh', {'refreshToken': pair['refreshToken']})[1]['code'] == 'USER_DISABLED'
    # Already-issued access remains valid by the explicitly documented policy.
    assert ok('GET', '/auth/me', token=pair['accessToken'])['status'] == 'DISABLED'
    ok('PATCH', '/users/' + user['id'] + '/status', {'status': 'ACTIVE'}, staff)
    pair = ok('POST', '/auth/change-password', {'currentPassword': 'NewIdentity@123', 'newPassword': 'FinalIdentity@123'}, pair['accessToken'])
    assert api('POST', '/auth/logout', {'refreshToken': pair['refreshToken']}, pair['accessToken'])[0] == 204
    assert api('POST', '/auth/refresh', {'refreshToken': pair['refreshToken']})[1]['code'] == 'SESSION_EXPIRED'
    print('Identity checks passed: bcrypt, role constraints, login normalization, refresh rotation, logout, profile, password revocation and staff disable/enable.')


if __name__ == '__main__':
    main()
