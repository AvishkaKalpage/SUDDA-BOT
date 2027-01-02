
const MAX_AGE = 24 * 60 * 60 * 1000;
const MAX_CACHE = 250;
const statuses = new Map();

function unwrapMessage(message) {
  let current = message || {};
  for (let i = 0; i < 5; i++) {
    const next = current.ephemeralMessage?.message ||
      current.viewOnceMessage?.message ||
      current.viewOnceMessageV2?.message ||
      current.documentWithCaptionMessage?.message;
    if (!next) break;
    current = next;
  }
  return current;
}

function rememberStatuses(messages) {
  const now = Date.now();
  for (const msg of messages || []) {
    if (msg.key?.remoteJid !== 'status@broadcast' || !msg.message) continue;
    const sender = msg.key.participant || msg.key.remoteJid;
    if (!sender || sender === 'status@broadcast') continue;
    const content = unwrapMessage(msg.message);
    if (!content.imageMessage && !content.videoMessage) continue;
    const key = sender + ':' + (msg.key.id || now);
    const messageTime = Number(msg.messageTimestamp);
    const receivedAt = Number.isFinite(messageTime) && messageTime > 0 ? messageTime * 1000 : now;
    statuses.set(key, { msg, sender, receivedAt });
  }
  for (const [key, item] of statuses) {
    if (now - item.receivedAt > MAX_AGE) statuses.delete(key);
  }
  while (statuses.size > MAX_CACHE) statuses.delete(statuses.keys().next().value);
}

async function sendLatestStory(sock, jid, number) {
  const digits = String(number || '').replace(/\D/g, '');
  if (digits.length < 9 || digits.length > 15) {
    await sock.sendMessage(jid, { text: '💡 *භාවිතය:* .story 947XXXXXXXX\nBotට පෙනෙන contact status එකක number එක දෙන්න.' });
    return true;
  }
  const matches = [...statuses.values()]
    .filter(item => item.sender.split('@')[0].replace(/\D/g, '') === digits)
    .sort((a, b) => b.receivedAt - a.receivedAt);
  if (!matches.length) {
    await sock.sendMessage(jid, { text: '📭 ඒ contact එකේ පැය 24 ඇතුළත ලැබුණු image/video status එකක් bot cache එකේ නැහැ. Status එක bot account එකට පෙනෙන ලෙස තිබිය යුතුයි.' });
    return true;
  }
  const item = matches[0];
  const { downloadMediaMessage } = await import('@whiskeysockets/baileys');
  const buffer = await downloadMediaMessage(item.msg, 'buffer', {}, {
    logger: console,
    reuploadRequest: sock.updateMediaMessage
  });
  const content = unwrapMessage(item.msg.message);
  if (content.imageMessage) {
    await sock.sendMessage(jid, { image: buffer, caption: '📱 Status copy • SUDDA BOT' });
  } else {
    await sock.sendMessage(jid, {
      video: buffer,
      caption: '📱 Status copy • SUDDA BOT',
      mimetype: content.videoMessage.mimetype || 'video/mp4'
    });
  }
  return true;
}

module.exports = { rememberStatuses, sendLatestStory };
