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
