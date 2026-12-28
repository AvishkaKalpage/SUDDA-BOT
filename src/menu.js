const menus = {
  home: {
    title: '🏠 SUDDA BOT | MAIN MENU',
    body: 'අංකයක් reply කරන්න 👇\n\n1️⃣ Sticker Maker\n2️⃣ Video & Image\n3️⃣ AI Features\n4️⃣ More Features\n5️⃣ Extra Features\n6️⃣ Account & Settings\n\nඋදා: 1 යවන්න.'
  },
  more: {
    title: '📚 MORE FEATURES',
    body: 'අංකයක් යවන්න 👇\n\n1️⃣ Download Center\n2️⃣ Daily Utilities\n3️⃣ Group Management\n0️⃣ Home'
  },
  extras: {
    title: '✨ EXTRA FEATURES',
    body: 'අංකයක් යවන්න 👇\n\n1️⃣ Sinhala Voice (coming soon)\n2️⃣ Music & Audio (coming soon)\n3️⃣ Story Downloader (coming soon)\n0️⃣ Home'
  },
  account: {
    title: '👑 ACCOUNT & SETTINGS',
    body: 'අංකයක් යවන්න 👇\n\n1️⃣ Premium Membership (coming soon)\n2️⃣ Auto Reply & Welcome\n3️⃣ Owner Admin Panel\n0️⃣ Home'
  }
};

const pages = {
  menu_sticker: ['🎨 STICKER MAKER', '• .sticker — image/video එකක් sticker කරන්න\n• .toimg — sticker එක image කරන්න'],
  menu_media: ['🎬 VIDEO & IMAGE TOOLS', '• .sticker — image/video sticker\n• .toimg — sticker to PNG'],
  menu_ai: ['🤖 AI FEATURES', '• .ai [question] — AI chat\n• .imagine [prompt] — AI image\n⚙️ OpenAI API key අවශ්‍යයි'],
  menu_download: ['📥 DOWNLOAD CENTER', '• .dl [link] — public video download\n• .download [link] — same command\n\nYouTube / Instagram / Facebook / TikTok public links.\n⚠️ Max 45MB, max 10 minutes. Private/login videos support නැහැ.'],
  menu_utils: ['🧰 DAILY UTILITIES', '• .weather [city] — live weather\n• .calc [expression] — calculator\n• .qr [text] — QR code'],
  menu_group: ['👥 GROUP MANAGEMENT', '• .welcome on/off\n• .antilink on/off\n• .kick @user\n• .promote / .demote\n⚠️ Botට group admin අවසර අවශ්‍යයි'],
  menu_voice: ['🎙️ SINHALA VOICE', '🚧 Sinhala TTS සහ voice-to-text තවම implement කරලා නැහැ.'],
  menu_music: ['🎵 MUSIC & AUDIO', '🚧 Music search සහ audio tools තවම implement කරලා නැහැ.'],
  menu_story: ['📱 STORY DOWNLOADER', '🚧 Story download තවම implement කරලා නැහැ.'],
  menu_premium: ['💎 PREMIUM MEMBERSHIP', '🚧 Premium plans තවම implement කරලා නැහැ.'],
  menu_auto: ['💬 AUTO REPLY & WELCOME', '• .setreply trigger | reply\n• .autoreply on/off\n• .welcome on/off (groups)'],
  menu_owner: ['⚙️ OWNER ADMIN PANEL', '🚧 Owner tools තවම implement කරලා නැහැ.']
};

const sessions = new Map();
const { proto, generateWAMessageFromContent } = require('@whiskeysockets/baileys');

async function sendMenu(sock, jid, title, body, buttons) {
  const text = '*' + title + '*\n\n' + body;
  if (typeof sock.relayMessage === 'function' && sock.user?.id) {
    try {
      const nativeButtons = buttons.map(([label, id]) => ({
        name: 'quick_reply',
        buttonParamsJson: JSON.stringify({ display_text: label, id })
      }));
      const content = {
        viewOnceMessage: {
          message: {
            messageContextInfo: { deviceListMetadata: {}, deviceListMetadataVersion: 2 },
            interactiveMessage: proto.Message.InteractiveMessage.create({
              body: proto.Message.InteractiveMessage.Body.create({ text }),
              footer: proto.Message.InteractiveMessage.Footer.create({ text: 'SUDDA BOT' }),
              nativeFlowMessage: proto.Message.InteractiveMessage.NativeFlowMessage.create({
                buttons: nativeButtons
              })
            })
          }
        }
      };
      const message = generateWAMessageFromContent(jid, content, { userJid: sock.user.id });
      await sock.relayMessage(jid, message.message, { messageId: message.key.id });
      return;
    } catch (error) {
      console.error('Interactive menu failed; using text menu:', error.message);
    }
  }
  await sock.sendMessage(jid, { text: text + '\n\n' + buttons.map((b, i) => (i + 1) + '️⃣ ' + b[0]).join('\n') + '\n\nඅංකයක් reply කරන්න.' });
}

async function sendHome(sock, jid) {
  sessions.set(jid, 'home');
  const m = menus.home;
  await sendMenu(sock, jid, m.title, m.body, [
    ['Sticker Maker', 'menu_sticker'],
    ['Video & Image', 'menu_media'],
    ['AI Features', 'menu_ai'],
    ['More Features', 'menu_more'],
    ['Extra Features', 'menu_extras'],
    ['Account & Settings', 'menu_account']
  ]);
}

async function sendCategory(sock, jid, id, isOwner) {
  if (id === 'menu_home' || id === 'menu_back') return sendHome(sock, jid);
  if (['menu_more', 'menu_extras', 'menu_account'].includes(id)) {
    const section = id.slice(5);
    sessions.set(jid, section);
    const m = menus[section];
    const buttonSets = {
      more: [['Download Center', 'menu_download'], ['Daily Utilities', 'menu_utils'], ['Group Management', 'menu_group'], ['Home', 'menu_home']],
      extras: [['Sinhala Voice', 'menu_voice'], ['Music & Audio', 'menu_music'], ['Story Downloader', 'menu_story'], ['Home', 'menu_home']],
      account: [['Premium Membership', 'menu_premium'], ['Auto Reply & Welcome', 'menu_auto'], ['Owner Admin Panel', 'menu_owner'], ['Home', 'menu_home']]
    };
    return sendMenu(sock, jid, m.title, m.body, buttonSets[section]);
  }
  if (id === 'menu_owner' && !isOwner) {
    await sock.sendMessage(jid, { text: '⛔ මෙම menu එක Bot Ownerට පමණයි.' });
    return;
  }
  const p = pages[id];
  if (!p) return false;
  sessions.set(jid, id);
  await sendMenu(sock, jid, p[0], p[1], [['Home', 'menu_home']]);
  return true;
}

async function handleMenuInput(sock, jid, input, isOwner) {
  const value = String(input || '').trim();
  if (/^(menu|\.menu|\.help)$/i.test(value)) {
    await sendHome(sock, jid);
    return true;
  }
  if (!/^\d+$/.test(value)) return false;
  const page = sessions.get(jid) || 'home';
  const n = Number(value);
  if (n === 0) {
    await sendHome(sock, jid);
    return true;
  }
  const choices = {
    home: ['menu_sticker', 'menu_media', 'menu_ai', 'menu_more', 'menu_extras', 'menu_account'],
    more: ['menu_download', 'menu_utils', 'menu_group'],
    extras: ['menu_voice', 'menu_music', 'menu_story'],
    account: ['menu_premium', 'menu_auto', 'menu_owner']
  };
  const direct = {
    menu_sticker: ['menu_sticker', 'menu_media', 'menu_ai'],
    menu_media: ['menu_sticker', 'menu_media', 'menu_ai'],
    menu_ai: ['menu_sticker', 'menu_media', 'menu_ai'],
    menu_download: ['menu_download', 'menu_utils', 'menu_group'],
    menu_utils: ['menu_download', 'menu_utils', 'menu_group'],
    menu_group: ['menu_download', 'menu_utils', 'menu_group'],
    menu_voice: ['menu_voice', 'menu_music', 'menu_story'],
    menu_music: ['menu_voice', 'menu_music', 'menu_story'],
    menu_story: ['menu_voice', 'menu_music', 'menu_story'],
    menu_premium: ['menu_premium', 'menu_auto', 'menu_owner'],
    menu_auto: ['menu_premium', 'menu_auto', 'menu_owner'],
    menu_owner: ['menu_premium', 'menu_auto', 'menu_owner']
  };
  const ids = choices[page] || direct[page] || choices.home;
  if (n < 1 || n > ids.length) {
    await sock.sendMessage(jid, { text: '⚠️ වලංගු අංකයක් තෝරන්න. 0 යවලා Home menu එකට යන්න.' });
    return true;
  }
  await sendCategory(sock, jid, ids[n - 1], isOwner);
  return true;
}

module.exports = { sendHome, sendCategory, handleMenuInput };
