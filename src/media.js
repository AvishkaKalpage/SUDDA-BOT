const sharp = require('sharp');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const ffmpegPath = require('ffmpeg-static');

function getMediaMessage(msg) {
  const context = msg.message?.extendedTextMessage?.contextInfo;
  if (context?.quotedMessage) {
    return {
      key: { remoteJid: msg.key.remoteJid, id: context.stanzaId, participant: context.participant },
      message: context.quotedMessage
    };
  }
  return msg;
}

function runFfmpeg(args) {
  return new Promise((resolve, reject) => {
    const child = spawn(ffmpegPath, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let error = '';
    child.stderr.on('data', chunk => { error += chunk.toString(); });
    child.on('error', reject);
    child.on('close', code => code === 0 ? resolve() : reject(new Error(error.slice(-1200) || 'FFmpeg failed')));
  });
}

async function makeSticker(sock, msg, jid) {
  const source = getMediaMessage(msg);
  const image = source.message?.imageMessage;
  const video = source.message?.videoMessage;
  if (!image && !video) {
    await sock.sendMessage(jid, { text: '📸 Image/video එකකට .sticker caption එක දාන්න, නැත්නම් media එකකට reply කරලා .sticker යවන්න.' });
    return;
  }
  const { downloadMediaMessage } = await import('@whiskeysockets/baileys');
  const { downloadMediaMessage } = await import('@whiskeysockets/baileys');
  const buffer = await downloadMediaMessage(source, 'buffer', {}, { logger: console, reuploadRequest: sock.updateMediaMessage });
  let webp;
  if (video) {
    if ((video.seconds || 0) > 8) {
      await sock.sendMessage(jid, { text: '⏱️ Animated sticker එකට තත්පර 8ට අඩු video එකක් දෙන්න.' });
      return;
    }
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'sudda-sticker-'));
    const input = path.join(dir, 'input.mp4');
    const output = path.join(dir, 'sticker.webp');
    try {
      await fs.writeFile(input, buffer);
      await runFfmpeg(['-y', '-i', input, '-t', '6', '-vf', "fps=12,scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000,format=yuva420p", '-loop', '0', '-an', '-vsync', '0', '-quality', '65', output]);
      webp = await fs.readFile(output);
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  } else {
    webp = await sharp(buffer, { animated: false })
      .resize(512, 512, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82 }).toBuffer();
  }
  if (webp.length > 1024 * 1024) {
    await sock.sendMessage(jid, { text: '⚠️ Sticker file එක 1MB ඉක්මවයි. කෙටි/කුඩා media එකක් භාවිතා කරන්න.' });
    return;
  }
  await sock.sendMessage(jid, { sticker: webp });
}

async function stickerToImage(sock, msg, jid) {
  const source = getMediaMessage(msg);
  if (!source.message?.stickerMessage) {
    await sock.sendMessage(jid, { text: '🖼️ Sticker එකකට reply කරලා .toimg යවන්න.' });
    return;
  }
  const { downloadMediaMessage } = await import('@whiskeysockets/baileys');
  const buffer = await downloadMediaMessage(source, 'buffer', {}, { logger: console, reuploadRequest: sock.updateMediaMessage });
  const png = await sharp(buffer, { animated: false }).png().toBuffer();
  await sock.sendMessage(jid, { image: png, caption: 'Converted by SUDDA BOT' });
}
module.exports = { makeSticker, stickerToImage };
