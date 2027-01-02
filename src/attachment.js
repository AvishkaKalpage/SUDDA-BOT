// The photo or voice message that .ai is asked about: sent with the command, or replied to.
const sharp = require('sharp');
const fs = require('node:fs/promises');
const { withSpeechFile } = require('./audio');

const MAX_BYTES = 20 * 1024 * 1024;
const WRAPPERS = ['ephemeralMessage', 'documentWithCaptionMessage', 'viewOnceMessage', 'viewOnceMessageV2', 'viewOnceMessageV2Extension'];

function unwrap(message) {
  let content = message || {};
  let once = false;
  for (let i = 0; i < 5; i++) {
    const wrapper = WRAPPERS.find(name => content[name]?.message);
    if (!wrapper) break;
    once = once || wrapper.startsWith('viewOnce');
    content = content[wrapper].message;
  }
  return { content, once };
}

// A photo or audio, also when it was sent as a document.
function mediaIn({ content, once }) {
  const file = content.imageMessage || content.audioMessage || content.documentMessage;
  if (!file) return null;
  const type = content.imageMessage ? 'image/' : content.audioMessage ? 'audio/' : String(file.mimetype);
  const kind = type.startsWith('image/') ? 'photo' : type.startsWith('audio/') ? 'voice' : null;
  return kind && { kind, once: once || !!file.viewOnce };
}

function findAttachment(msg) {
  const own = unwrap(msg.message);
  const attached = mediaIn(own);
  if (attached) return { ...attached, source: { key: msg.key, message: own.content } };
  const context = own.content.extendedTextMessage?.contextInfo;
  const quoted = unwrap(context?.quotedMessage);
  const replied = mediaIn(quoted);
  if (!replied) return null;
  const key = { remoteJid: msg.key.remoteJid, id: context.stanzaId, participant: context.participant };
  return { ...replied, source: { key, message: quoted.content } };
}

// Downloads it in a form Gemini takes: a modest JPEG, or small mono MP3.
async function loadAttachment(sock, { kind, source }) {
  const { downloadMediaMessage } = await import('@whiskeysockets/baileys');
  const buffer = await downloadMediaMessage(source, 'buffer', {}, { logger: console, reuploadRequest: sock.updateMediaMessage });
  if (!buffer?.length || buffer.length > MAX_BYTES) throw new Error('File එක හිස් හෝ 20MB සීමාව ඉක්මවලා.');
  if (kind === 'voice') {
    const mp3 = await withSpeechFile(buffer, file => fs.readFile(file));
    return { kind, mimeType: 'audio/mp3', data: mp3.toString('base64') };
  }
  const jpeg = await sharp(buffer).rotate().resize(1536, 1536, { fit: 'inside', withoutEnlargement: true })
    .flatten({ background: '#ffffff' }).jpeg({ quality: 85 }).toBuffer();
  return { kind, mimeType: 'image/jpeg', data: jpeg.toString('base64') };
}

module.exports = { findAttachment, loadAttachment };
