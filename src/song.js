// .song finds a song on YouTube by its name and offers it as MP3 or MP4 with two buttons.
const downloader = require('./downloader');
const { menuShownAt } = require('./menu');
const { prefix } = require('./config');

// How long "1" or "2" still answers an offer. The buttons themselves work any time.
const OFFER_TIMEOUT = 10 * 60 * 1000;
const offers = new Map();

const clock = seconds => Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');

async function offerSong(sock, jid, query) {
  const term = String(query || '').trim();
  if (!term) return sock.sendMessage(jid, { text: 'භාවිතය: ' + prefix + 'song සිංදුවේ නම' });
  if (term.length > 100) return sock.sendMessage(jid, { text: 'Song name එක අකුරු 100කට අඩුවෙන් දෙන්න.' });
  await sock.sendMessage(jid, { text: '🔎 සිංදුව හොයමින් ඉන්නවා...' });
  const song = await downloader.findSong(term);
  if (!song) return sock.sendMessage(jid, { text: '🎵 විනාඩි 10ට අඩු සිංදුවක් හොයාගන්න බැරි වුණා. වෙන නමකින් try කරන්න.' });

  offers.set(jid, { id: song.id, at: Date.now() });
  const channel = song.channel || song.uploader;
  const body = '🎵 *' + String(song.title || 'Song').slice(0, 150) + '*\n' +
    (channel ? '👤 ' + channel + '\n' : '') +
    '⏱️ ' + clock(song.duration) + '\n\n' +
    'MP3 (sound) හෝ MP4 (video) තෝරන්න 👇\n(1 = MP3, 2 = MP4 කියලා reply කරන්නත් පුළුවන්)';
  if (sock.user?.id) {
    try {
      return await sock.sendMessage(jid, {
        replyButtons: {
          body,
          footer: 'SUDDA BOT',
          buttons: [{ id: 'song:mp3:' + song.id, text: '🎵 MP3' }, { id: 'song:mp4:' + song.id, text: '🎬 MP4' }]
        }
      });
    } catch (error) {
      console.error('Song buttons failed; using text:', error.message);
    }
  }
  return sock.sendMessage(jid, { text: body });
}

// The song and format a message asks for: a tapped button, or 1 / 2 soon after an offer.
function songChoice(jid, input) {
  const button = /^song:(mp3|mp4):([\w-]{6,20})$/.exec(input);
  if (button) return { format: button[1], id: button[2] };
  const offer = offers.get(jid);
  // A menu opened after the offer takes the numbers over.
  if (!offer || !/^[12]$/.test(input) || Date.now() - offer.at > OFFER_TIMEOUT || menuShownAt(jid) > offer.at) return null;
  return { format: input === '1' ? 'mp3' : 'mp4', id: offer.id };
}

async function sendSong(sock, jid, { format, id }) {
  const url = 'https://www.youtube.com/watch?v=' + id;
  await sock.sendMessage(jid, { text: format === 'mp3' ? '🎵 MP3 එක download කරමින් ඉන්නවා...' : '📥 Video එක download කරමින් ඉන්නවා...' });
  let result;
  try {
    if (format === 'mp3') {
      result = await downloader.downloadAudio(url);
      const fileName = (result.title.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'song') + '.mp3';
      await sock.sendMessage(jid, { audio: { url: result.file }, mimetype: 'audio/mpeg', fileName });
    } else {
      result = await downloader.downloadVideo(url);
      await sock.sendMessage(jid, {
        video: { url: result.file },
        mimetype: 'video/mp4',
        caption: '🎬 ' + result.title + '\nDownloaded by SUDDA BOT' + (result.muted ? '\n🔇 මේකේ sound එකක් හොයාගන්න බැරි වුණා.' : '')
      });
    }
  } finally {
    if (result) downloader.cleanupDownload(result.dir);
  }
}

module.exports = { offerSong, songChoice, sendSong };
