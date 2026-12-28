const fs = require('fs');
const os = require('os');
const path = require('path');
const ytdlp = require('youtube-dl-exec');

const MAX_BYTES = 45 * 1024 * 1024;
const ALLOWED_HOSTS = [
  'youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be',
  'instagram.com', 'www.instagram.com',
  'facebook.com', 'www.facebook.com', 'fb.watch',
  'tiktok.com', 'www.tiktok.com', 'vm.tiktok.com', 'vt.tiktok.com'
];

function validateUrl(value) {
  let parsed;
  try { parsed = new URL(value); } catch { throw new Error('නිවැරදි link එකක් එවන්න.'); }
  if (parsed.protocol !== 'https:') throw new Error('HTTPS links පමණක් support කරනවා.');
  if (parsed.username || parsed.password || parsed.port) throw new Error('මේ link format එක support කරන්නේ නැහැ.');
  const hostname = parsed.hostname.toLowerCase().replace(/\.$/, '');
  if (!ALLOWED_HOSTS.includes(hostname)) {
    throw new Error('YouTube, Instagram, Facebook හෝ TikTok public links පමණක් support කරනවා.');
  }
  parsed.hostname = hostname;
  return parsed.toString();
}

async function downloadVideo(input) {
  const url = validateUrl(input);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sudda-dl-'));
  const output = path.join(dir, '%(title).80B-%(id)s.%(ext)s');
  try {
    const info = await ytdlp(url, {
      dumpSingleJson: true,
      noWarnings: true,
      noPlaylist: true,
      skipDownload: true,
      socketTimeout: 20
    }, { timeout: 60000, windowsHide: true });

    if (info.duration && info.duration > 600) throw new Error('විනාඩි 10ට වැඩි videos download කරන්න බැහැ.');
    await ytdlp(url, {
      noWarnings: true,
      noPlaylist: true,
      noPart: true,
      maxFilesize: '45M',
      format: 'best[ext=mp4][height<=720]/best[height<=720]/best',
      mergeOutputFormat: 'mp4',
      output,
      restrictFilenames: true,
      socketTimeout: 20
    }, { timeout: 180000, windowsHide: true });

    const files = fs.readdirSync(dir).filter(name => !name.endsWith('.part') && fs.statSync(path.join(dir, name)).isFile());
    if (!files.length) throw new Error('Video file එක ලැබුණේ නැහැ. Link එක private/unsupported වෙන්න පුළුවන්.');
    const file = path.join(dir, files[0]);
    const stat = fs.statSync(file);
    if (!stat.isFile() || stat.size > MAX_BYTES) throw new Error('Video එක 45MB සීමාව ඉක්මවලා.');
    return { file, dir, title: info.title || 'SUDDA BOT video' };
  } catch (error) {
    fs.rmSync(dir, { recursive: true, force: true });
    if (error.message?.includes('max-filesize') || error.message?.includes('File is larger')) {
      throw new Error('Video එක 45MB සීමාව ඉක්මවලා.');
    }
    throw error;
  }
}

async function downloadAudio(input) {
  const url = validateUrl(input);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sudda-audio-dl-'));
  const output = path.join(dir, '%(title).80B-%(id)s.%(ext)s');
  try {
    const info = await ytdlp(url, {
      dumpSingleJson: true,
      noWarnings: true,
      noPlaylist: true,
      skipDownload: true,
      socketTimeout: 20
    }, { timeout: 60000, windowsHide: true });
    if (info.duration && info.duration > 600) throw new Error('විනාඩි 10ට වැඩි audio download කරන්න බැහැ.');
    await ytdlp(url, {
      noWarnings: true,
      noPlaylist: true,
      noPart: true,
      maxFilesize: '45M',
      format: 'bestaudio/best',
      extractAudio: true,
      audioFormat: 'mp3',
      audioQuality: '5',
      output,
      restrictFilenames: true,
      socketTimeout: 20
    }, { timeout: 180000, windowsHide: true });
    const files = fs.readdirSync(dir).filter(name => !name.endsWith('.part') && fs.statSync(path.join(dir, name)).isFile());
    if (!files.length) throw new Error('Audio file එක ලැබුණේ නැහැ. Link එක private/unsupported වෙන්න පුළුවන්.');
    const file = path.join(dir, files[0]);
    const stat = fs.statSync(file);
    if (!stat.isFile() || stat.size > MAX_BYTES) throw new Error('Audio එක 45MB සීමාව ඉක්මවලා.');
    return { file, dir, title: info.title || 'SUDDA BOT audio' };
  } catch (error) {
    fs.rmSync(dir, { recursive: true, force: true });
    if (error.message?.includes('max-filesize') || error.message?.includes('File is larger')) {
      throw new Error('Audio එක 45MB සීමාව ඉක්මවලා.');
    }
    throw error;
  }
}

async function searchMusic(query) {
  const term = String(query || '').trim();
  if (!term) return 'භාවිතය: .music [song / artist name]';
  if (term.length > 100) return 'Song name එක අකුරු 100කට අඩුවෙන් දෙන්න.';
  const result = await ytdlp('ytsearch5:' + term, {
    dumpSingleJson: true,
    flatPlaylist: true,
    noWarnings: true,
    skipDownload: true
  }, { timeout: 60000, windowsHide: true });
  const entries = (result.entries || []).slice(0, 5);
  if (!entries.length) return '🎵 ඒ නමට music results හමු වුණේ නැහැ.';
  return '🎵 *MUSIC SEARCH*\n' + entries.map((item, index) => {
    const id = item.id || '';
    const url = item.url?.startsWith('http') ? item.url : 'https://www.youtube.com/watch?v=' + id;
    return (index + 1) + '. ' + String(item.title || 'Untitled').slice(0, 100) + '\n' + url;
  }).join('\n\n') + '\n\n⚠️ Download කරන්න අයිතිය/අවසර ඇති content පමණක් භාවිතා කරන්න.';
}

function cleanupDownload(dir) {
  if (dir) fs.rmSync(dir, { recursive: true, force: true });
}

module.exports = { downloadVideo, downloadAudio, searchMusic, cleanupDownload, validateUrl };
