const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeSponsor, pickAdUnitId, chooseBanner } = require('../adsLogic');

const SPONSOR = { name: 'Main St Coins', text: 'Free appraisals every Saturday', click_url: 'https://example.com/sponsor/click' };

test('normalizeSponsor accepts a complete sponsor', () => {
  assert.deepEqual(normalizeSponsor({ sponsor: SPONSOR }), {
    name: 'Main St Coins',
    text: 'Free appraisals every Saturday',
    clickUrl: 'https://example.com/sponsor/click',
    imageUrl: null,
  });
});

test('normalizeSponsor treats missing or malformed data as no sponsor', () => {
  assert.equal(normalizeSponsor(null), null);
  assert.equal(normalizeSponsor({ sponsor: null }), null);
  assert.equal(normalizeSponsor({ sponsor: { ...SPONSOR, name: '' } }), null);
  assert.equal(normalizeSponsor({ sponsor: { ...SPONSOR, click_url: 'http://insecure.example.com' } }), null);
  assert.equal(normalizeSponsor({ sponsor: { ...SPONSOR, click_url: 'javascript:alert(1)' } }), null);
  assert.equal(normalizeSponsor({ sponsor: { ...SPONSOR, text: '' } }), null);
});

test('normalizeSponsor keeps only https images and trims long text', () => {
  const withImage = normalizeSponsor({ sponsor: { ...SPONSOR, text: 'x'.repeat(200), image_url: 'https://cdn.example.com/b.png' } });
  assert.equal(withImage.imageUrl, 'https://cdn.example.com/b.png');
  assert.equal(withImage.text.length, 90);
  assert.equal(normalizeSponsor({ sponsor: { ...SPONSOR, image_url: 'http://cdn.example.com/b.png' } }).imageUrl, null);
});

test('pickAdUnitId uses the test unit in development, never a real one', () => {
  const unitIds = { ios: 'ca-app-pub-123/456', android: 'ca-app-pub-123/789' };
  assert.equal(pickAdUnitId({ platform: 'ios', isDev: true, testUnitId: 'TEST', unitIds }), 'TEST');
  assert.equal(pickAdUnitId({ platform: 'ios', isDev: false, testUnitId: 'TEST', unitIds }), 'ca-app-pub-123/456');
  assert.equal(pickAdUnitId({ platform: 'android', isDev: false, testUnitId: 'TEST', unitIds }), 'ca-app-pub-123/789');
});

test('pickAdUnitId shows nothing in production without a valid unit id', () => {
  assert.equal(pickAdUnitId({ platform: 'ios', isDev: false, testUnitId: 'TEST', unitIds: {} }), null);
  assert.equal(pickAdUnitId({ platform: 'ios', isDev: false, testUnitId: 'TEST', unitIds: { ios: 'ca-app-pub-123~456' } }), null);
});

test('chooseBanner prefers a direct sponsor, then AdMob, then nothing', () => {
  const sponsor = normalizeSponsor({ sponsor: SPONSOR });
  assert.equal(chooseBanner({ sponsor, adsAvailable: true, unitId: 'u' }).kind, 'sponsor');
  assert.deepEqual(chooseBanner({ sponsor: null, adsAvailable: true, unitId: 'u' }), { kind: 'admob', unitId: 'u' });
  assert.equal(chooseBanner({ sponsor: null, adsAvailable: false, unitId: 'u' }).kind, 'none');
  assert.equal(chooseBanner({ sponsor: null, adsAvailable: true, unitId: null }).kind, 'none');
});
