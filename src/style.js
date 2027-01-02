// Shared looks for the bot's messages. WhatsApp has only one font, so headings borrow Unicode's
// bold sans-serif letters. Commands stay in normal letters, so that they can be typed and copied.
const LETTERS = [[65, 90, 0x1D5D4], [97, 122, 0x1D5EE], [48, 57, 0x1D7EC]];

const fancy = text => String(text).replace(/[A-Za-z0-9]/g, letter => {
  const code = letter.charCodeAt(0);
  const [first, , start] = LETTERS.find(([from, to]) => code >= from && code <= to);
  return String.fromCodePoint(start + code - first);
});

// A heading with a border on the left only: a right border cannot line up in a phone font.
const box = (icon, title, lines = []) =>
  ['╭━━〔 ' + icon + ' ' + fancy(title) + ' 〕', ...lines.map(line => '┃ ' + line), '╰━━━━━━━━━━━━'].join('\n');

// Names and titles from outside must not break WhatsApp's *bold* and _italic_ marks.
const clean = (text, max = 150) => Array.from(String(text || '').replace(/[*_~`\s]+/g, ' ').trim()).slice(0, max).join('');

function greeting(name, now = new Date()) {
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Colombo', hour: '2-digit', hourCycle: 'h23' }).format(now));
  const time = hour >= 5 && hour < 12 ? '🌅 සුබ උදෑසනක්'
    : hour >= 12 && hour < 16 ? '☀️ සුබ දහවලක්'
    : hour >= 16 && hour < 19 ? '🌆 සුබ සන්ධ්‍යාවක්'
    : '🌙 සුබ රාත්‍රියක්';
  const who = clean(name, 25);
  return ['👋 හායි' + (who ? ' *' + who + '*' : '') + '!', time];
}

const videoCaption = result => '🎬 *' + clean(result.title) + '*\n\n✨ _Downloaded by SUDDA BOT_' +
  (result.muted ? '\n🔇 මේකේ sound එකක් හොයාගන්න බැරි වුණා.' : '');

module.exports = { fancy, box, clean, greeting, videoCaption };
