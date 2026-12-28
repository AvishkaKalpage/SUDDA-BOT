const sharp = require('sharp');
const { downloadMediaMessage } = require('@whiskeysockets/baileys');

function getMediaMessage(msg) {
  const context = msg.message?.extendedTextMessage?.contextInfo;
  if (context?.quotedMessage) {
    return {
      key: {
        remoteJid: msg.key.remoteJid,
        id: context.stanzaId,
        participant: context.participant
      },
      message: context.quotedMessage
    };
  }
  return msg;
}

async function makeSticker(sock, msg, jid) {
  const source = getMediaMessage(msg);
  const media = source.message?.imageMessage || source.message?.videoMessage;
  if (!media) {
    await sock.sendMessage(jid, { text: '📸 Image එකකට .sticker කියලා caption දාන්න, නැත්නම් image එකකට reply කරලා .sticker යවන්න.' });
    return;
  }
  if (source.message.videoMessage) {
    await sock.sendMessage(jid, { text: '🎞️ Video sticker support එක ඊළඟ update එකේ එකතු කරනවා. දැනට image sticker විතරයි.' });
    return;
  }
  const buffer = await downloadMediaMessage(source, 'buffer', {}, { logger: console, reuploadRequest: sock.updateMediaMessage });
  const webp = await sharp(buffer, { animated: false })
    .resize(512, 512, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer();
  await sock.sendMessage(jid, { sticker: webp });
}

async function stickerToImage(sock, msg, jid) {
  const source = getMediaMessage(msg);
  if (!source.message?.stickerMessage) {
    await sock.sendMessage(jid, { text: '🖼️ Sticker එකකට reply කරලා .toimg යවන්න.' });
    return;
  }
  const buffer = await downloadMediaMessage(source, 'buffer', {}, { logger: console, reuploadRequest: sock.updateMediaMessage });
  const png = await sharp(buffer, { animated: false }).png().toBuffer();
  await sock.sendMessage(jid, { image: png, caption: 'Converted by SUDDA BOT' });
}

module.exports = { makeSticker, stickerToImage };
