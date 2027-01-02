// Every feature sits in one category. The main menu lists them all with their commands;
// picking one (a list row, or its number) shows how to use each command.
const categories = [
  {
    id: 'menu_download',
    title: '📥 Download',
    commands: '.mp4 .mp3 .story',
    lines: () => [
      '▫️ *.mp4* link — video එක (*.dl* ත් පුළුවන්)',
      '▫️ *.mp3* link — sound එක විතරක් (MP3)',
      '▫️ *.story* link — public video story එක',
      '▫️ *.story* 947XXXXXXXX — botට ලැබුණු WhatsApp status එක',
      '',
      '✅ YouTube, Facebook, TikTok, Instagram',
      '⚠️ Public videos විතරයි, විනාඩි 10 / 45MB දක්වා. ඔබට අවසර ඇති ඒවා පමණක් download කරන්න.'
    ]
  },
  {
    id: 'menu_music',
    title: '🎵 Music & Audio',
    commands: '.song .music .toaudio .tovoice',
    lines: () => [
      '▫️ *.song* සිංදුවේ නම — MP3 / MP4 තෝරලා download කරන්න',
      '▫️ *.music* සිංදුවේ නම — YouTube links හොයලා දෙනවා',
      '▫️ *.toaudio* — video එකකට reply කරලා MP3 කරන්න',
      '▫️ *.tovoice* — video එකකට reply කරලා voice note කරන්න'
    ]
  },
  {
    id: 'menu_sticker',
    title: '🎨 Sticker',
    commands: '.sticker .toimg',
    lines: () => [
      '▫️ *.sticker* — photo/video එකක caption එකට දාන්න, නැත්නම් ඒකට reply කරන්න (video තත්පර 8ට අඩු)',
      '▫️ *.toimg* — sticker එකකට reply කරලා photo එකක් කරන්න'
    ]
  },
  {
    id: 'menu_ai',
    title: '🤖 AI & Voice',
    commands: '.ai .imagine .tts .transcribe',
    lines: () => [
      '▫️ *.ai* ප්‍රශ්නය — AI chat (කලින් ඇහුවා මතක තියාගන්නවා)',
      '▫️ *.imagine* විස්තරය — AI image එකක් (විනාඩියකට එකයි)',
      '▫️ *.tts* text — text එක voice එකක් කරන්න',
      '▫️ *.transcribe* — voice එකකට reply කරලා text කරන්න',
      '',
      '🆓 ඔක්කොම free. Daily limits තියෙනවා; *.tts* වලට ඒක පොඩියි.'
    ]
  },
  {
    id: 'menu_utils',
    title: '🧰 Tools',
    commands: '.weather .calc .qr .ping .about',
    lines: () => [
      '▫️ *.weather* Colombo — කාලගුණය',
      '▫️ *.calc* 125+40 — calculator',
      '▫️ *.qr* text හෝ link — QR code එකක්',
      '▫️ *.ping* — bot online ද බලන්න',
      '▫️ *.about* — bot ගැන'
    ]
  },
  {
    id: 'menu_group',
    title: '👥 Group',
    commands: '.welcome .antilink .kick .promote .demote',
    lines: () => [
      '▫️ *.welcome* on/off — අලුත් අයව පිළිගන්න',
      '▫️ *.antilink* on/off — links delete කරන්න',
      '▫️ *.kick* @user — group එකෙන් අයින් කරන්න',
      '▫️ *.promote* @user — admin දෙන්න',
      '▫️ *.demote* @user — admin අයින් කරන්න',
      '',
      '⚠️ Group admins ලට විතරයි; bot එකත් admin වෙන්න ඕන.'
    ]
  },
  {
    id: 'menu_auto',
    title: '💬 Auto Reply',
    commands: '.setreply .autoreply',
    lines: () => [
      '▫️ *.setreply* hi | hello — කවුරුහරි "hi" කිව්වම "hello" යවන්න',
      '▫️ *.autoreply* on/off'
    ]
  },
  {
    id: 'menu_premium',
    title: '👑 Premium & Owner',
    commands: '.premium .owner',
    lines: isOwner => [
      '▫️ *.premium request* — Premium ඉල්ලන්න',
      '▫️ *.premium status* — ඔබේ membership එක',
      '',
      ...(isOwner
        ? [
          '▫️ *.owner* — Owner panel',
          '▫️ *.premium add* @user [days]',
          '▫️ *.premium remove* @user',
          '▫️ *.premium list* / *requests*'
        ]
        : ['🔒 Owner commands Bot Ownerට පමණයි.'])
    ]
  }
];

// Rows of menus sent before the categories were reorganised can still be tapped.
const oldIds = { menu_media: 'menu_sticker', menu_voice: 'menu_ai', menu_story: 'menu_download', menu_owner: 'menu_premium' };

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
        list: { body: text, footer: 'SUDDA BOT', buttonText: 'Open menu', sections: [{ title, rows }] }
      });
      return;
    } catch (error) {
      console.error('Interactive menu failed; using text menu:', error.message);
    }
  }
  await sock.sendMessage(jid, { text });
}

async function sendHome(sock, jid) {
  const list = categories.map((c, i) => `*${i + 1}. ${c.title}*\n${c.commands}`).join('\n\n');
  await sendMenu(sock, jid, 'Categories',
    `*🤖 SUDDA BOT — MENU*\n\n${list}\n\n👇 විස්තර බලන්න category එකක් තෝරන්න, නැත්නම් අංකය reply කරන්න.`,
    categories.map(c => ({ title: c.title, description: c.commands, id: c.id })));
}

async function sendCategory(sock, jid, id, isOwner) {
  const category = categories.find(c => c.id === (oldIds[id] || id));
  if (!category) return sendHome(sock, jid);
  await sendMenu(sock, jid, category.title,
    `*${category.title}*\n\n${category.lines(isOwner).join('\n')}\n\n0️⃣ Main menu`,
    [{ title: '🏠 Main menu', id: 'menu_home' }]);
}

async function handleMenuInput(sock, jid, input, isOwner) {
  const value = String(input || '').trim();
  if (/^(menu|\.menu|\.help)$/i.test(value)) {
    await sendHome(sock, jid);
    return true;
  }
  if (!/^\d$/.test(value) || !(Date.now() - shownAt.get(jid) < MENU_TIMEOUT)) return false;
  const n = Number(value);
  if (n === 0) await sendHome(sock, jid);
  else if (categories[n - 1]) await sendCategory(sock, jid, categories[n - 1].id, isOwner);
  else await sock.sendMessage(jid, { text: '⚠️ වලංගු අංකයක් තෝරන්න. 0 යවලා Main menu එකට යන්න.' });
  return true;
}

const menuShownAt = jid => shownAt.get(jid) || 0;

module.exports = { sendHome, sendCategory, handleMenuInput, menuShownAt };
