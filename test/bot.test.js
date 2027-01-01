const test = require('node:test');
const assert = require('node:assert/strict');
const { validateUrl } = require('../src/downloader');
const { sendHome, handleMenuInput } = require('../src/menu');

test('accepts HTTPS links from supported video platforms', () => {
  assert.equal(validateUrl('https://youtu.be/abc123'), 'https://youtu.be/abc123');
  assert.equal(validateUrl('https://www.instagram.com/reel/example/'), 'https://www.instagram.com/reel/example/');
});

test('rejects non-HTTPS and unapproved hosts', () => {
  assert.throws(() => validateUrl('http://youtube.com/watch?v=x'), /HTTPS/);
  assert.throws(() => validateUrl('https://youtube.com.evil.example/watch?v=x'), /public links/);
  assert.throws(() => validateUrl('https://evil.youtube.com/watch?v=x'), /public links/);
  assert.throws(() => validateUrl('https://example.com/video'), /public links/);
});

test('rejects credentials and custom ports', () => {
  assert.throws(() => validateUrl('https://user:pass@youtube.com/watch?v=x'), /format/);
  assert.throws(() => validateUrl('https://youtube.com:8443/watch?v=x'), /format/);
});

test('numbered menu navigates from home into More and back home', async () => {
  const sent = [];
  const sock = { sendMessage: async (jid, payload) => sent.push({ jid, payload }) };
  await sendHome(sock, 'test@s.whatsapp.net');
  assert.match(sent[0].payload.text, /MAIN MENU/);
  await handleMenuInput(sock, 'test@s.whatsapp.net', '4', false);
  assert.match(sent[1].payload.text, /MORE FEATURES/);
  await handleMenuInput(sock, 'test@s.whatsapp.net', '0', false);
  assert.match(sent[2].payload.text, /MAIN MENU/);
});

test('connected socket gets the menu as a list button through sendMessage', async () => {
  const sent = [];
  const sock = { user: { id: '94700000000@s.whatsapp.net' }, sendMessage: async (jid, payload) => sent.push(payload) };
  await sendHome(sock, 'test@s.whatsapp.net');
  assert.equal(sent.length, 1);
  assert.equal(sent[0].list.buttonText, 'Open menu');
  assert.deepEqual(sent[0].list.sections[0].rows.map(row => row.id),
    ['menu_sticker', 'menu_media', 'menu_ai', 'menu_more', 'menu_extras', 'menu_account']);
});

test('owner-only menu refuses non-owner', async () => {
  const sent = [];
  const sock = { sendMessage: async (jid, payload) => sent.push(payload) };
  await sendHome(sock, 'test@s.whatsapp.net');
  await handleMenuInput(sock, 'test@s.whatsapp.net', '6', false);
  await handleMenuInput(sock, 'test@s.whatsapp.net', '3', false);
  assert.match(sent.at(-1).text, /Ownerට පමණයි/);
});


test('owner panel blocks non-owners and displays owner commands', async () => {
  const { handleAdminCommand } = require('../src/admin');
  const sent = [];
  const sock = { sendMessage: async (jid, payload) => sent.push(payload) };
  const msg = { key: { participant: '94700000000@s.whatsapp.net' }, message: {} };
  assert.equal(await handleAdminCommand(sock, msg, 'test@g.us', '.owner', '', false), true);
  assert.match(sent[0].text, /Ownerට පමණයි/);
  assert.equal(await handleAdminCommand(sock, msg, 'test@g.us', '.owner', '', true), true);
  assert.match(sent[1].text, /premium add/);
});


test('story command reports usage for an invalid contact number', async () => {
  const { sendLatestStory } = require('../src/story');
  const sent = [];
  const sock = { sendMessage: async (jid, payload) => sent.push(payload) };
  assert.equal(await sendLatestStory(sock, 'test@s.whatsapp.net', '12'), true);
  assert.match(sent[0].text, /\.story 947XXXXXXXX/);
});

test('owner can grant and revoke a manual premium membership', async () => {
  const { handleAdminCommand } = require('../src/admin');
  const store = require('../src/store');
  const sent = [];
  const sock = { sendMessage: async (jid, payload) => sent.push(payload) };
  const msg = { key: { participant: '94700000000@s.whatsapp.net' }, message: {} };
  const target = '94700000001@s.whatsapp.net';
  assert.equal(await handleAdminCommand(sock, msg, 'test@g.us', '.premium', 'add 94700000001 3', true), true);
  assert.ok(Number(store.get('premium', target, {}).expiresAt) > Date.now());
  assert.match(sent.at(-1).text, /දින 3ක Premium/);
  assert.equal(await handleAdminCommand(sock, msg, 'test@g.us', '.premium', 'remove 94700000001', true), true);
  assert.equal(Number(store.get('premium', target, {}).expiresAt), 0);
});


test('users can request premium and owner can review pending requests', async () => {
  const { handleAdminCommand } = require('../src/admin');
  const store = require('../src/store');
  const sent = [];
  const sock = { sendMessage: async (jid, payload) => sent.push(payload) };
  const user = '94700000002@s.whatsapp.net';
  const userMsg = { key: { remoteJid: user }, message: {} };
  const ownerMsg = { key: { participant: '94700000000@s.whatsapp.net' }, message: {} };
  assert.equal(await handleAdminCommand(sock, userMsg, user, '.premium', 'request', false), true);
  assert.ok(store.get('premium', 'requests', []).some(item => item.jid === user));
  assert.equal(await handleAdminCommand(sock, ownerMsg, 'owner@g.us', '.premium', 'requests', true), true);
  assert.match(sent.at(-1).text, /94700000002/);
  store.set('premium', 'requests', store.get('premium', 'requests', []).filter(item => item.jid !== user));
});


test('music search explains usage when no query is provided', async () => {
  const { searchMusic } = require('../src/downloader');
  assert.match(await searchMusic(''), /\.music \[song \/ artist name\]/);
});

test('normalizes trailing-dot hostnames before allowlist checking', () => {
  assert.equal(validateUrl('https://youtube.com./watch?v=x'), 'https://youtube.com/watch?v=x');
});

test('pasted YouTube cookies are rebuilt as a cookie file', () => {
  const { cookieFileText } = require('../src/downloader');
  const pasted = [
    '# Netscape HTTP Cookie File',
    '.youtube.com TRUE / TRUE 1800000000 SID abc',
    '#HttpOnly_.youtube.com\tTRUE\t/\tTRUE\t0\tHSID\tdef',
    'a stray line'
  ].join('\r\n');
  assert.equal(cookieFileText(pasted), [
    '# Netscape HTTP Cookie File',
    '.youtube.com\tTRUE\t/\tTRUE\t1800000000\tSID\tabc',
    '#HttpOnly_.youtube.com\tTRUE\t/\tTRUE\t0\tHSID\tdef',
    ''
  ].join('\n'));
  assert.equal(cookieFileText('not cookies'), '');
  // A phone or a web form may join everything into one line.
  assert.equal(cookieFileText(pasted.replace(/\s+/g, ' ')), cookieFileText(pasted));
  assert.equal(cookieFileText('.youtube.com TRUE / TRUE 0 EMPTY .youtube.com TRUE / TRUE 0 SID abc'), [
    '# Netscape HTTP Cookie File',
    '.youtube.com\tTRUE\t/\tTRUE\t0\tEMPTY\t',
    '.youtube.com\tTRUE\t/\tTRUE\t0\tSID\tabc',
    ''
  ].join('\n'));
});

test('a YouTube bot check is tried again, other errors are not', async t => {
  // Log lines written during a test can corrupt the test runner's own output stream.
  t.mock.method(console, 'log', () => {});
  const { retryBotCheck } = require('../src/downloader');
  const seen = [];
  const result = await retryBotCheck(['first', 'second', 'third'], async option => {
    seen.push(option);
    if (option !== 'third') throw new Error('ERROR: Sign in to confirm you’re not a bot.');
    return 'done';
  }, 0);
  assert.equal(result, 'done');
  assert.deepEqual(seen, ['first', 'second', 'third']);
  let calls = 0;
  const failWith = message => async () => { calls++; throw new Error(message); };
  await assert.rejects(retryBotCheck(['a', 'b'], failWith('Unsupported URL'), 0), /Unsupported/);
  assert.equal(calls, 1);
  await assert.rejects(retryBotCheck(['a', 'b'], failWith('not a bot'), 0), /not a bot/);
  assert.equal(calls, 3);
});
