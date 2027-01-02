const test = require('node:test');
const assert = require('node:assert/strict');
const { validateUrl } = require('../src/downloader');
const { sendHome, sendCategory, handleMenuInput } = require('../src/menu');
const { fancy, clean, greeting } = require('../src/style');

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

const textSock = sent => ({ sendMessage: async (jid, payload) => sent.push(payload) });

test('main menu lists every category and a number opens one', async () => {
  const sent = [];
  const sock = textSock(sent);
  const jid = 'numbers@s.whatsapp.net';
  await sendHome(sock, jid);
  for (const command of ['.mp4', '.mp3', '.story', '.song', '.music', '.toaudio', '.tovoice', '.sticker', '.toimg', '.ai', '.imagine',
    '.tts', '.transcribe', '.weather', '.calc', '.qr', '.ping', '.about', '.welcome', '.antilink', '.kick', '.promote',
    '.demote', '.setreply', '.autoreply', '.premium', '.owner']) {
    assert.ok(sent[0].text.includes(command), command);
  }
  assert.equal(await handleMenuInput(sock, jid, '1', false), true);
  assert.ok(sent[1].text.includes(fancy('Download')));
  assert.match(sent[1].text, /\.mp4/);
  assert.equal(await handleMenuInput(sock, jid, '0', false), true);
  assert.ok(sent[2].text.includes(fancy('SUDDA BOT')));
});

test('numbers are left alone until a menu has been opened', async () => {
  const sent = [];
  const sock = textSock(sent);
  assert.equal(await handleMenuInput(sock, 'quiet@s.whatsapp.net', '3', false), false);
  await sendHome(sock, 'quiet@s.whatsapp.net');
  assert.equal(await handleMenuInput(sock, 'quiet@s.whatsapp.net', '2024', false), false);
  assert.equal(sent.length, 1);
});

test('connected socket gets the menu as a list button through sendMessage', async () => {
  const sent = [];
  const sock = { user: { id: '94700000000@s.whatsapp.net' }, sendMessage: async (jid, payload) => sent.push(payload) };
  await sendHome(sock, 'test@s.whatsapp.net');
  assert.equal(sent.length, 1);
  assert.equal(sent[0].list.buttonText, '📋 Open menu');
  const rows = sent[0].list.sections[0].rows;
  assert.deepEqual(rows.map(row => row.id),
    ['menu_download', 'menu_sticker', 'menu_ai', 'menu_utils', 'menu_group', 'menu_auto', 'menu_premium']);
  // WhatsApp's limits for list rows.
  for (const row of rows) assert.ok(row.title.length <= 24 && row.description.length <= 72, row.title);
});

test('rows of older menus still open something', async () => {
  const sent = [];
  const sock = textSock(sent);
  await sendCategory(sock, 'old@s.whatsapp.net', 'menu_media', false);
  assert.ok(sent.at(-1).text.includes(fancy('Sticker')));
  await sendCategory(sock, 'old@s.whatsapp.net', 'menu_music', false);
  assert.match(sent.at(-1).text, /\.tovoice/);
  await sendCategory(sock, 'old@s.whatsapp.net', 'menu_more', false);
  assert.ok(sent.at(-1).text.includes(fancy('SUDDA BOT')));
});

test('owner commands are shown only to the owner', async () => {
  const sent = [];
  const sock = textSock(sent);
  await sendCategory(sock, 'test@s.whatsapp.net', 'menu_premium', false);
  assert.doesNotMatch(sent.at(-1).text, /premium add/);
  assert.match(sent.at(-1).text, /Ownerට පමණයි/);
  await sendCategory(sock, 'test@s.whatsapp.net', 'menu_premium', true);
  assert.match(sent.at(-1).text, /premium add/);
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

test('.ai asks Gemini, remembers the chat and explains a used-up free limit', async t => {
  t.mock.method(console, 'error', () => {});
  const { askAI } = require('../src/ai');
  const requests = [];
  let reply = { status: 200, body: { candidates: [{ content: { parts: [{ text: 'thinking', thought: true }, { text: '## Colombo\nඒක **අගනුවර**.' }] } }] } };
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    requests.push({ url, headers: options.headers, body: JSON.parse(options.body) });
    return new Response(JSON.stringify(reply.body), { status: reply.status });
  });
  process.env.GEMINI_API_KEY = ' test-key\n';
  t.after(() => delete process.env.GEMINI_API_KEY);

  assert.equal(await askAI('Colombo කියන්නේ මොකක්ද?', 'chat-1'), '*Colombo*\nඒක *අගනුවර*.');
  assert.match(requests[0].url, /models\/gemini-3\.5-flash-lite:generateContent$/);
  assert.equal(requests[0].headers['x-goog-api-key'], 'test-key');
  assert.equal(requests[0].body.contents.length, 1);

  await askAI('තව කියන්න', 'chat-1');
  assert.deepEqual(requests[1].body.contents.map(turn => turn.role), ['user', 'model', 'user']);
  await askAI('hi', 'chat-2');
  assert.equal(requests[2].body.contents.length, 1);

  reply = { status: 429, body: {} };
  await assert.rejects(askAI('hi', 'chat-1'), /limit/);
  reply = { status: 400, body: { error: { message: 'API key not valid. Please pass a valid API key.' } } };
  await assert.rejects(askAI('hi', 'chat-1'), /GEMINI_API_KEY/);
});

test('.ai says which key to add when there is none', async () => {
  const { askAI } = require('../src/ai');
  const saved = process.env.OPENAI_API_KEY;
  delete process.env.OPENAI_API_KEY;
  assert.match(await askAI('hi', 'chat-3'), /GEMINI_API_KEY/);
  if (saved !== undefined) process.env.OPENAI_API_KEY = saved;
});

test('.tts moves to the next free voice model when one is used up', async t => {
  t.mock.method(console, 'error', () => {});
  const { tts } = require('../src/audio');
  const models = [];
  t.mock.method(globalThis, 'fetch', async url => {
    models.push(url.match(/models\/([^:]+)/)[1]);
    return new Response('{}', { status: 429 });
  });
  process.env.GEMINI_API_KEY = 'test-key';
  t.after(() => delete process.env.GEMINI_API_KEY);
  await assert.rejects(tts('ආයුබෝවන්'), /limit/);
  assert.deepEqual(models, ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts']);
});

test('.imagine draws for free, from an English prompt, waiting when asked to', async t => {
  t.mock.method(console, 'error', () => {});
  const { imagine } = require('../src/ai');
  const saved = process.env.OPENAI_API_KEY;
  delete process.env.OPENAI_API_KEY;
  process.env.GEMINI_API_KEY = 'test-key';
  t.after(() => {
    delete process.env.GEMINI_API_KEY;
    if (saved !== undefined) process.env.OPENAI_API_KEY = saved;
  });
  const urls = [];
  let busy = true;
  t.mock.method(globalThis, 'fetch', async url => {
    urls.push(url);
    if (url.includes('generativelanguage')) {
      return Response.json({ candidates: [{ content: { parts: [{ text: 'a sunset over the sea' }] } }] });
    }
    if (busy) {
      busy = false;
      return new Response('{}', { status: 402, headers: { 'retry-after': '0' } });
    }
    return new Response('jpeg bytes', { headers: { 'content-type': 'image/jpeg' } });
  });
  assert.equal((await imagine('මුහුද උඩ හිරු බැස යනවා')).toString(), 'jpeg bytes');
  assert.equal(urls.length, 3);
  assert.match(urls[1], /^https:\/\/image\.pollinations\.ai\/prompt\/a%20sunset%20over%20the%20sea\?/);
  await assert.rejects(imagine('  '), /\.imagine/);
});

test('.song picks the first result that can be downloaded', () => {
  const { pickSong } = require('../src/downloader');
  const entries = [{ id: 'live', duration: 200, live_status: 'is_live' }, { id: 'mix', duration: 3600 }, { id: 'unknown' }, { id: 'song', duration: 215 }];
  assert.equal(pickSong(entries).id, 'song');
  assert.equal(pickSong([{ id: 'mix', duration: 3600 }]), null);
});

test('.song offers MP3 and MP4 buttons and sends the chosen one', async t => {
  const downloader = require('../src/downloader');
  const { offerSong, songChoice, sendSong } = require('../src/song');
  t.mock.method(downloader, 'findSong', async () => ({ id: 'dQw4w9WgXcQ', title: 'A / song', duration: 215, channel: 'Singer' }));
  const asked = [];
  const cleaned = [];
  t.mock.method(downloader, 'downloadAudio', async url => { asked.push(url); return { file: '/tmp/a.mp3', dir: '/tmp/a', title: 'A / song' }; });
  t.mock.method(downloader, 'cleanupDownload', dir => cleaned.push(dir));
  const sent = [];
  const sock = { user: { id: '1@s.whatsapp.net' }, sendMessage: async (jid, payload) => sent.push(payload) };
  const jid = 'song@s.whatsapp.net';

  assert.equal(songChoice(jid, '1'), null);
  await offerSong(sock, jid, 'a song');
  const offer = sent.at(-1).replyButtons;
  assert.match(offer.body, /A \/ song[\s\S]*Singer[\s\S]*3:35/);
  assert.deepEqual(offer.buttons.map(button => button.id), ['song:mp3:dQw4w9WgXcQ', 'song:mp4:dQw4w9WgXcQ']);
  assert.deepEqual(songChoice(jid, 'song:mp4:dQw4w9WgXcQ'), { format: 'mp4', id: 'dQw4w9WgXcQ' });
  assert.deepEqual(songChoice(jid, '2'), { format: 'mp4', id: 'dQw4w9WgXcQ' });

  await sendSong(sock, jid, songChoice(jid, '1'));
  assert.deepEqual(asked, ['https://www.youtube.com/watch?v=dQw4w9WgXcQ']);
  assert.equal(sent.at(-1).fileName, 'A   song.mp3');
  assert.deepEqual(cleaned, ['/tmp/a']);

  // A menu opened later takes the numbers over.
  await new Promise(resolve => setTimeout(resolve, 5));
  await sendHome(sock, jid);
  assert.equal(songChoice(jid, '1'), null);
});

test('.song says how to use it when no name is given', async () => {
  const { offerSong } = require('../src/song');
  const sent = [];
  await offerSong({ sendMessage: async (jid, payload) => sent.push(payload) }, 'x@s.whatsapp.net', ' ');
  assert.match(sent[0].text, /\.song/);
});

test('headings use bold letters and the greeting follows Sri Lankan time', async () => {
  assert.equal(fancy('AI & Tools 24'), '𝗔𝗜 & 𝗧𝗼𝗼𝗹𝘀 𝟮𝟰');
  assert.equal(clean(' *_Nim_*\n~al~ '), 'Nim al');
  // 03:00 UTC is 08:30 in Colombo, 15:00 UTC is 20:30.
  assert.deepEqual(greeting('Nimal', new Date('2027-01-02T03:00:00Z')), ['👋 හායි *Nimal*!', '🌅 සුබ උදෑසනක්']);
  assert.deepEqual(greeting('', new Date('2027-01-02T15:00:00Z')), ['👋 හායි!', '🌙 සුබ රාත්‍රියක්']);
  const sent = [];
  await handleMenuInput(textSock(sent), 'hello@s.whatsapp.net', '.menu', false, 'Kasun');
  assert.match(sent[0].text, /හායි \*Kasun\*!/);
});

test('new members are welcomed only after .welcome on', async () => {
  const { handleGroupCommand, handleWelcome } = require('../src/group');
  const sent = [];
  const admin = '94700000009@s.whatsapp.net';
  const sock = {
    sendMessage: async (jid, payload) => sent.push(payload),
    groupMetadata: async () => ({ participants: [{ id: admin, admin: 'admin' }] })
  };
  const jid = 'welcome-' + Date.now() + '@g.us';
  const joined = { id: jid, action: 'add', participants: [{ id: '123456789@lid' }] };
  await handleWelcome(sock, joined);
  assert.equal(sent.length, 0);
  await handleGroupCommand(sock, { message: {} }, jid, admin, '.welcome', 'on');
  await handleWelcome(sock, joined);
  assert.match(sent.at(-1).text, /@123456789!/);
  assert.deepEqual(sent.at(-1).mentions, ['123456789@lid']);
});

test('.ai finds the photo or voice message it is asked about', () => {
  const { findAttachment } = require('../src/attachment');
  const key = { remoteJid: 'chat@g.us', participant: '1@lid' };
  const reply = quotedMessage => ({ key, message: { extendedTextMessage: { text: '.ai', contextInfo: { stanzaId: 'A1', participant: '2@lid', quotedMessage } } } });

  const own = findAttachment({ key, message: { ephemeralMessage: { message: { imageMessage: { caption: '.ai what' } } } } });
  assert.equal(own.kind, 'photo');
  assert.equal(own.once, false);
  assert.ok(own.source.message.imageMessage);
  const voice = findAttachment(reply({ audioMessage: {} }));
  assert.equal(voice.kind, 'voice');
  assert.deepEqual(voice.source.key, { remoteJid: 'chat@g.us', id: 'A1', participant: '2@lid' });
  assert.equal(findAttachment(reply({ documentWithCaptionMessage: { message: { documentMessage: { mimetype: 'image/png' } } } })).kind, 'photo');
  assert.equal(findAttachment(reply({ documentMessage: { mimetype: 'application/pdf' } })), null);
  assert.equal(findAttachment(reply({ conversation: 'hi' })), null);
  assert.equal(findAttachment({ key, message: { conversation: '.ai hi' } }), null);
  assert.equal(findAttachment(reply({ viewOnceMessageV2: { message: { imageMessage: {} } } })).once, true);
  assert.equal(findAttachment(reply({ audioMessage: { viewOnce: true } })).once, true);
});

test('.ai sends a photo with the question and keeps only the latest one', async t => {
  const { askAI } = require('../src/ai');
  const requests = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    requests.push(JSON.parse(options.body));
    return Response.json({ candidates: [{ content: { parts: [{ text: 'answer' }] } }] });
  });
  process.env.GEMINI_API_KEY = 'test-key';
  t.after(() => delete process.env.GEMINI_API_KEY);
  const media = data => requests.at(-1).contents.flatMap(turn => turn.parts).filter(part => part.inline_data).map(part => part.inline_data.data).join() === data;

  await askAI('', 'media-chat', { kind: 'photo', mimeType: 'image/jpeg', data: 'one' });
  assert.deepEqual(requests[0].contents[0].parts[0], { inline_data: { mime_type: 'image/jpeg', data: 'one' } });
  assert.match(requests[0].contents[0].parts[1].text, /photo/);
  await askAI('what colour?', 'media-chat');
  assert.ok(media('one'));
  await askAI('and this?', 'media-chat', { kind: 'voice', mimeType: 'audio/mp3', data: 'two' });
  assert.ok(media('two'));
  await askAI('more', 'media-chat', { kind: 'photo', mimeType: 'image/jpeg', data: 'x'.repeat(4 * 1024 * 1024) });
  await askAI('and?', 'media-chat');
  assert.ok(media(''));
});
