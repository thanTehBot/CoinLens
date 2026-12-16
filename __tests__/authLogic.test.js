const test = require('node:test');
const assert = require('node:assert/strict');
const { isAdminUser, mapSupabaseUser, mergeProfileRole, friendlyAuthError, newPasswordError, EMAIL_NOT_CONFIRMED_MESSAGE } = require('../authLogic');

test('recognizes admin users only by role', () => {
  assert.equal(isAdminUser({ role: 'admin' }), true);
  assert.equal(isAdminUser({ role: 'Admin' }), true);
  assert.equal(isAdminUser({ role: 'member' }), false);
  assert.equal(isAdminUser({ email: 'admin@coinlens.app' }), false);
  assert.equal(isAdminUser(null), false);
});

test('mapSupabaseUser returns null for no user', () => {
  assert.equal(mapSupabaseUser(null), null);
  assert.equal(mapSupabaseUser(undefined), null);
});

test('mapSupabaseUser never trusts user_metadata.role - a user could set this on themselves', () => {
  const mapped = mapSupabaseUser({
    id: 'abc-123',
    email: 'jane@example.com',
    created_at: '2024-01-01T00:00:00.000Z',
    user_metadata: { name: 'Jane', role: 'admin' },
  });
  assert.equal(mapped.id, 'abc-123');
  assert.equal(mapped.name, 'Jane');
  assert.equal(mapped.email, 'jane@example.com');
  assert.equal(mapped.role, 'member');
  assert.equal(mapped.createdAt, Date.parse('2024-01-01T00:00:00.000Z'));
});

test('mapSupabaseUser defaults role to member and name to email', () => {
  const mapped = mapSupabaseUser({ id: 'x', email: 'guest@example.com', user_metadata: {} });
  assert.equal(mapped.role, 'member');
  assert.equal(mapped.name, 'guest@example.com');
});

test('mergeProfileRole applies the profiles-table role, the only trusted source', () => {
  const base = mapSupabaseUser({ id: 'x', email: 'a@example.com', user_metadata: {} });
  assert.equal(mergeProfileRole(base, 'admin').role, 'admin');
  assert.equal(mergeProfileRole(base, 'Admin').role, 'admin');
  assert.equal(mergeProfileRole(base, 'user').role, 'member');
  assert.equal(mergeProfileRole(base, null).role, 'member');
  assert.equal(mergeProfileRole(base, undefined).role, 'member');
  assert.equal(mergeProfileRole(null, 'admin'), null);
});

test('friendlyAuthError maps known Supabase messages', () => {
  assert.equal(
    friendlyAuthError({ message: 'User already registered' }),
    'An account with this email already exists.'
  );
  assert.equal(
    friendlyAuthError({ message: 'Invalid login credentials' }),
    'Incorrect email or password.'
  );
});

test('friendlyAuthError falls back to the raw message', () => {
  assert.equal(friendlyAuthError({ message: 'Some other error' }), 'Some other error');
  assert.equal(friendlyAuthError({}), 'Something went wrong. Please try again.');
});

test('isValidEmail accepts well-formed addresses', () => {
  const { isValidEmail } = require('../authLogic');
  for (const email of ['name@example.com', ' Name.Last+tag@sub.example.co.uk ', 'a_b-c@my-domain.io']) {
    assert.equal(isValidEmail(email), true, email);
  }
});

test('isValidEmail rejects malformed addresses', () => {
  const { isValidEmail } = require('../authLogic');
  for (const email of ['', null, 'plainaddress', 'name@', '@example.com', 'name@example', 'name@example.c',
    'na me@example.com', 'name@@example.com', 'name@exa_mple.com', 'name@-example.com', 'name@example..com',
    '.name@example.com', 'name.@example.com', 'na..me@example.com', `${'a'.repeat(65)}@example.com`]) {
    assert.equal(isValidEmail(email), false, String(email));
  }
});

test('friendlyAuthError maps Supabase invalid-email errors', () => {
  assert.equal(friendlyAuthError({ message: 'Email address "x@y" is invalid' }), 'Enter a valid email address.');
});

test('newPasswordError accepts a matching password of a valid length', () => {
  assert.equal(newPasswordError('secret1', 'secret1'), '');
  assert.equal(newPasswordError('x'.repeat(72), 'x'.repeat(72)), '');
});

test('newPasswordError matches the server length limits', () => {
  assert.match(newPasswordError('12345', '12345'), /at least 6/);
  assert.match(newPasswordError('x'.repeat(73), 'x'.repeat(73)), /72 characters or fewer/);
});

test('newPasswordError requires a matching confirmation', () => {
  assert.match(newPasswordError('secret1', ''), /confirm/);
  assert.equal(newPasswordError('secret1', 'secret2'), 'Passwords do not match.');
});

test('friendlyAuthError explains an unconfirmed email', () => {
  assert.equal(friendlyAuthError({ message: 'Email not confirmed' }), EMAIL_NOT_CONFIRMED_MESSAGE);
});

test('friendlyAuthError explains a wrong or expired reset code', () => {
  assert.equal(friendlyAuthError({ message: 'Token has expired or is invalid' }), 'That code is wrong or has expired. Request a new one.');
});
