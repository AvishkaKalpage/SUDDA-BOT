// Every feature sits in one category. The main menu lists them all with their commands;
// picking one (a list row, or its number) shows how to use each command.
const { fancy, box, greeting } = require('./style');

const categories = [
  {
    id: 'menu_download',
    icon: '📥',
    name: 'Download & Music',
    commands: '.song .mp4 .mp3 .music .story .toaudio .tovoice',
    lines: () => [
      '🎧 *.song* සිංදුවේ නම',
      '┗ MP3 / MP4 තෝරලා download කරන්න',
      '🎬 *.mp4* link',
      '┗ video එක (*.dl* ත් පුළුවන්)',
      '🎵 *.mp3* link',
      '┗ sound එක විතරක් (MP3)',
      '🔎 *.music* සිංදුවේ නම',
      '┗ YouTube links හොයලා දෙනවා',
      '📲 *.story* link',
      '┗ public video story එක',
      '🟢 *.story* 947XXXXXXXX',
      '┗ botට ලැබුණු WhatsApp status එක',
      '',
      '↩️ _Video එකකට reply කරලා:_',
      '🎼 *.toaudio* — MP3 කරන්න',
      '🎤 *.tovoice* — voice note කරන්න',
      '',
      '✅ YouTube • Facebook • TikTok • Instagram',
      '⚠️ Public videos විතරයි, විනාඩි 10 / 45MB දක්වා. ඔබට අවසර ඇති ඒවා පමණක් download කරන්න.'
    ]
  },
  {
    id: 'menu_sticker',
    icon: '🎨',
    name: 'Sticker',
    commands: '.sticker .toimg',
    lines: () => [
      '🖼️ *.sticker*',
      '┗ photo/video එකක caption එකට දාන්න, නැත්නම් ඒකට reply කරන්න (video තත්පර 8ට අඩු)',
      '🔄 *.toimg*',
      '┗ sticker එකකට reply කරලා photo එකක් කරන්න'
    ]
  },
  {
    id: 'menu_ai',
    icon: '🤖',
    name: 'AI & Voice',
    commands: '.ai .imagine .tts .transcribe',
    lines: () => [
      '💬 *.ai* ප්‍රශ්නය',
      '┗ AI chat (කලින් ඇහුවා මතක තියාගන්නවා)',
      '📷 *.ai* + photo / voice',
      '┗ photo එකක caption එකට දාන්න, නැත්නම් photo / voice එකකට reply කරන්න',
      '🪄 *.imagine* විස්තරය',
      '┗ AI image එකක් (විනාඩියකට එකයි)',
      '🎙️ *.tts* text',
      '┗ text එක voice එකක් කරන්න',
      '📝 *.transcribe*',
      '┗ voice එකකට reply කරලා text කරන්න',
      '',
      '🆓 ඔක්කොම free. Daily limits තියෙනවා; *.tts* වලට ඒක පොඩියි.'
    ]
  },
  {
    id: 'menu_utils',
    icon: '🧰',
    name: 'Tools',
    commands: '.weather .calc .qr .ping .about',
    lines: () => [
      '🌦️ *.weather* Colombo — කාලගුණය',
      '🧮 *.calc* 125+40 — calculator',
      '🔳 *.qr* text හෝ link — QR code එකක්',
      '🏓 *.ping* — bot online ද බලන්න',
      'ℹ️ *.about* — bot ගැන'
    ]
  },
  {
    id: 'menu_group',
    icon: '👥',
    name: 'Group',
    commands: '.welcome .antilink .kick .promote .demote',
    lines: () => [
      '🎉 *.welcome* on/off — අලුත් අයව පිළිගන්න',
      '🔗 *.antilink* on/off — links delete කරන්න',
      '👢 *.kick* @user — group එකෙන් අයින් කරන්න',
      '⬆️ *.promote* @user — admin දෙන්න',
      '⬇️ *.demote* @user — admin අයින් කරන්න',
      '',
      '⚠️ Group admins ලට විතරයි; bot එකත් admin වෙන්න ඕන.'
    ]
  },
  {
    id: 'menu_auto',
    icon: '💬',
    name: 'Auto Reply',
    commands: '.setreply .autoreply',
    lines: () => [
      '✍️ *.setreply* hi | hello',
      '┗ කවුරුහරි "hi" කිව්වම "hello" යවන්න',
      '🔁 *.autoreply* on/off'
    ]
  },
  {
    id: 'menu_premium',
    icon: '👑',
    name: 'Premium & Owner',
    commands: '.premium .owner',
    lines: isOwner => [
      '💎 *.premium request* — Premium ඉල්ලන්න',
      '📊 *.premium status* — ඔබේ membership එක',
      '',
      ...(isOwner
        ? [
          '👑 *.owner* — Owner panel',
          '➕ *.premium add* @user [days]',
          '➖ *.premium remove* @user',
          '📋 *.premium list* / *requests*'
        ]
        : ['🔒 Owner commands Bot Ownerට පමණයි.'])
    ]
  }
];

// Rows of menus sent before the categories were reorganised can still be tapped.
const oldIds = { menu_media: 'menu_sticker', menu_voice: 'menu_ai', menu_story: 'menu_download', menu_music: 'menu_download', menu_owner: 'menu_premium' };

// List rows and section titles take normal letters: WhatsApp limits their length.
const label = category => category.icon + ' ' + category.name;

// A single digit picks a category only for a while after a menu was shown in that chat,
// so that ordinary messages with numbers are left alone.
const MENU_TIMEOUT = 10 * 60 * 1000;
const shownAt = new Map();

async function sendMenu(sock, jid, title, text, rows) {
  shownAt.set(jid, Date.now());
  if (sock.user?.id) {
    try {
      // Use sendMessage, not relayMessage: only sendMessage adds the <biz> node
      // WhatsApp needs, and without it the menu never shows up.
      await sock.sendMessage(jid, {
        list: { body: text, footer: '⚡ SUDDA BOT', buttonText: '📋 Open menu', sections: [{ title, rows }] }
      });
      return;
    } catch (error) {
      console.error('Interactive menu failed; using text menu:', error.message);
    }
  }
  await sock.sendMessage(jid, { text });
}

// name: what the person calls themselves on WhatsApp, for the greeting.
async function sendHome(sock, jid, name) {
  const list = categories.map((c, i) => `${i + 1}\uFE0F\u20E3 ${c.icon} ${fancy(c.name)}\n┗ ${c.commands}`).join('\n\n');
  await sendMenu(sock, jid, 'Categories',
    `${box('✨', 'SUDDA BOT', greeting(name))}\n\n${list}\n\n👇 Category එකක් තෝරන්න, නැත්නම් අංකය reply කරන්න.`,
    categories.map(c => ({ title: label(c), description: c.commands, id: c.id })));
}

async function sendCategory(sock, jid, id, isOwner, name) {
  const category = categories.find(c => c.id === (oldIds[id] || id));
  if (!category) return sendHome(sock, jid, name);
  await sendMenu(sock, jid, label(category),
    `${box(category.icon, category.name)}\n\n${category.lines(isOwner).join('\n')}\n\n0️⃣ 🏠 Main menu`,
    [{ title: '🏠 Main menu', id: 'menu_home' }]);
}

async function handleMenuInput(sock, jid, input, isOwner, name) {
  const value = String(input || '').trim();
  if (/^(menu|\.menu|\.help)$/i.test(value)) {
    await sendHome(sock, jid, name);
    return true;
  }
  if (!/^\d$/.test(value) || !(Date.now() - shownAt.get(jid) < MENU_TIMEOUT)) return false;
  const n = Number(value);
  if (n === 0) await sendHome(sock, jid, name);
  else if (categories[n - 1]) await sendCategory(sock, jid, categories[n - 1].id, isOwner);
  else await sock.sendMessage(jid, { text: '⚠️ වලංගු අංකයක් තෝරන්න. 0 යවලා Main menu එකට යන්න.' });
  return true;
}

const menuShownAt = jid => shownAt.get(jid) || 0;

module.exports = { sendHome, sendCategory, handleMenuInput, menuShownAt };
