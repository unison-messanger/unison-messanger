const assert = require('node:assert/strict');
const test = require('node:test');
const { resolveCountryCode } = require('../server/geoCountry.cjs');

test('country suggestions use browser locale without sharing the client IP', async (t) => {
    const fetch = t.mock.method(globalThis, 'fetch', () => { throw new Error('unexpected network request'); });
    const detect = (language) => resolveCountryCode({
        headers: { 'accept-language': language, 'x-forwarded-for': '192.0.2.1' },
    });
    assert.equal(await detect('ru-RU,ru;q=0.9'), 'RU');
    assert.equal(await detect('invalid!,en-US;q=0,zh-Hant-TW;q=0.8'), 'TW');
    assert.equal(await detect('en,*'), null);
    assert.equal(await detect(undefined), null);
    assert.equal(fetch.mock.callCount(), 0);
});
