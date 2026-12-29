const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');
const ytdlp = require('youtube-dl-exec');
const ffmpegPath = require('ffmpeg-static');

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

function ffmpeg(args) {
  return new Promise(resolve => {
    execFile(ffmpegPath, ['-hide_banner', ...args], { timeout: 300000, windowsHide: true },
      (error, _stdout, stderr) => resolve({ ok: !error, log: String(stderr) }));
  });
}

// What ffmpeg finds in a file: its video and audio streams and the loudest point of the sound.
async function inspect(file) {
  const { log } = await ffmpeg(['-i', file, '-vn', '-af', 'volumedetect', '-f', 'null', '-']);
  const picture = log.match(/Stream #.*?Video: [^\n]*/)?.[0].trim() ?? '';
  const stream = log.match(/Stream #.*?Audio: [^\n]*/)?.[0].trim() ?? '';
  const peak = Number(log.match(/max_volume: (-?[\d.]+) dB/)?.[1] ?? -Infinity);
  return { picture, stream, peak, audible: peak > -60 };
}

// Turns a download into the kind of MP4 WhatsApp handles: H.264 picture, plain AAC sound and
// the index at the front. Facebook and some other sites can serve the sound as a separate
// file, so that is fetched when the video is silent.
async function prepareVideo(url, dir, video) {
  let source = video;
  let sound = await inspect(video);
  const { picture } = sound;
  console.log('🎞️ Video picture:', picture || 'no video stream');
  console.log('🎚️ Video sound:', sound.stream || 'no audio stream', '| peak dB:', sound.peak);
  if (!sound.audible) {
    try {
      await ytdlp(url, {
        noWarnings: true,
        noPlaylist: true,
        noPart: true,
        maxFilesize: '45M',
        format: 'ba',
        output: path.join(dir, 'sound.%(ext)s'),
        socketTimeout: 20
      }, { timeout: 180000, windowsHide: true });
      const name = fs.readdirSync(dir).find(name => name.startsWith('sound.') && path.join(dir, name) !== video);
      if (name) {
        source = path.join(dir, name);
        sound = await inspect(source);
        console.log('🎚️ Separate sound:', sound.stream || 'no audio stream', '| peak dB:', sound.peak);
      }
    } catch {
      console.log('🔇 This video has no separate sound to add');
    }
    if (!sound.audible) return { file: video, muted: true };
  }
  const joined = path.join(dir, 'joined.mp4');
  // Keep the picture as it is when phones can already play it; re-encoding is slow.
  const videoArgs = /Video: h264\b.*\byuv420p\b/.test(picture)
    ? ['-c:v', 'copy']
    : ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '26', '-pix_fmt', 'yuv420p',
      '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', '-threads', '2'];
  const { ok } = await ffmpeg(['-y', '-i', video, '-i', source, '-map', '0:v:0', '-map', '1:a:0',
    ...videoArgs, '-c:a', 'aac', '-ac', '2', '-ar', '44100', '-b:a', '128k', '-movflags', '+faststart', joined]);
  if (!ok) console.log('⚠️ Could not prepare a video for WhatsApp');
  return { file: ok ? joined : video, muted: false };
}

// YouTube often refuses server addresses; say so instead of showing yt-dlp's cookie advice.
function readable(error) {
  if (!error.message?.includes('Sign in to confirm')) return error;
  return new Error('YouTube මේ bot එකේ server එකෙන් download කරන එක block කරනවා. ටිකකින් ආයෙත් try කරන්න, නැත්නම් Facebook / TikTok / Instagram link එකක් එවන්න.', { cause: error });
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
    let file = path.join(dir, files[0]);
    let muted = false;
    if (!/\.(jpe?g|png|webp|gif|heic)$/i.test(file)) ({ file, muted } = await prepareVideo(url, dir, file));
    const stat = fs.statSync(file);
    if (!stat.isFile() || stat.size > MAX_BYTES) throw new Error('Video එක 45MB සීමාව ඉක්මවලා.');
    return { file, dir, muted, title: info.title || 'SUDDA BOT video' };
  } catch (error) {
    fs.rmSync(dir, { recursive: true, force: true });
    if (error.message?.includes('max-filesize') || error.message?.includes('File is larger')) {
      throw new Error('Video එක 45MB සීමාව ඉක්මවලා.');
    }
    throw readable(error);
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
      ffmpegLocation: ffmpegPath,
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
    throw readable(error);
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
