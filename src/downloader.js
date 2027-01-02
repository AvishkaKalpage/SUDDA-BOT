const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');
const ytdlp = require('youtube-dl-exec');
const ffmpegPath = require('ffmpeg-static');
const { fancy } = require('./style');

const MAX_BYTES = 45 * 1024 * 1024;
// YouTube serves picture and sound separately. These choices take the sharpest H.264 picture (up
// to 720p, which phones play without slow conversion) that keeps the video under the size limit,
// so a longer video gets a smaller picture. The later lines are for when sizes or H.264 are missing.
const M4A = 'ba[ext=m4a][abr<?200]';
const YOUTUBE_VIDEO_FORMAT = [
  `bv[vcodec^=avc1][width<=1280][height<=1280][filesize<34M]+${M4A}`,
  `bv[vcodec^=avc1][width<=1280][height<=1280][filesize_approx<34M]+${M4A}`,
  `bv[vcodec^=avc1][height<=480]+${M4A}`,
  'b[height<=720]',
  'bv[height<=480]+ba',
  'b'
].join('/');
const OTHER_VIDEO_FORMAT = 'best[ext=mp4][height<=720]/best[height<=720]/best';
const YOUTUBE_HOSTS = ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be'];
const ALLOWED_HOSTS = [
  ...YOUTUBE_HOSTS,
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

// YouTube's bot check on server addresses comes and goes, so a refused look-up is worth
// repeating. The last try also asks as more of YouTube's player apps.
const YOUTUBE_TRIES = [
  {},
  {},
  { extractorArgs: 'youtube:player_client=default,tv,tv_downgraded,ios_producer' }
];

async function retryBotCheck(tries, run, delayMs = 2000) {
  for (let i = 0; ; i++) {
    try {
      return await run(tries[i]);
    } catch (error) {
      if (i + 1 >= tries.length || !/not a bot/i.test(error.message)) throw error;
      console.log(`🔁 YouTube bot check, trying again (${i + 2}/${tries.length})`);
      await new Promise(resolve => setTimeout(resolve, (i + 1) * delayMs));
    }
  }
}

// Turns the pasted text of a cookies.txt export into a file yt-dlp can read. A phone or a web
// form can turn its tabs and line breaks into spaces, so each cookie is found by its shape:
// domain, TRUE/FALSE, path, TRUE/FALSE, expiry, name, value. Everything else is dropped, so it
// never reaches the logs.
function cookieFileText(value) {
  const words = String(value || '').trim().split(/\s+/);
  const flag = word => word === 'TRUE' || word === 'FALSE';
  const startsCookie = i => /^(#HttpOnly_)?\.?[\w-]+(\.[\w-]+)+$/.test(words[i]) && flag(words[i + 1]);
  const lines = [];
  for (let i = 0; i + 5 < words.length; i++) {
    if (!startsCookie(i) || !words[i + 2].startsWith('/') || !flag(words[i + 3]) || !/^\d+(\.\d+)?$/.test(words[i + 4])) continue;
    // A cookie's value can be empty; then the next word already belongs to another cookie.
    const hasValue = i + 6 < words.length && !startsCookie(i + 6);
    lines.push([...words.slice(i, i + 6), hasValue ? words[i + 6] : ''].join('\t'));
    i += hasValue ? 6 : 5;
  }
  return lines.length ? '# Netscape HTTP Cookie File\n' + lines.join('\n') + '\n' : '';
}

// Extra yt-dlp options for YouTube: Node.js to run YouTube's player scripts, and the owner's
// cookies when the YOUTUBE_COOKIES variable is set.
function youtubeOptions(dir) {
  const options = { jsRuntimes: 'node:' + process.execPath };
  if (!process.env.YOUTUBE_COOKIES) return options;
  const text = cookieFileText(process.env.YOUTUBE_COOKIES);
  if (!text) {
    console.log('⚠️ YOUTUBE_COOKIES is set but has no cookie lines');
    return options;
  }
  options.cookies = path.join(dir, 'cookies.txt');
  fs.writeFileSync(options.cookies, text, { mode: 0o600 });
  console.log('🍪 Using YOUTUBE_COOKIES');
  return options;
}

// Reads a video's details and returns the options the download steps should use. For YouTube
// the details are saved and reused, so that each video is looked up only once.
async function lookUp(url, dir) {
  const youtube = YOUTUBE_HOSTS.includes(new URL(url).hostname);
  // A folder of their own, so these files are never mistaken for the download.
  const workDir = path.join(dir, 'youtube');
  if (youtube) fs.mkdirSync(workDir);
  const base = youtube ? youtubeOptions(workDir) : {};
  const { info, options } = await retryBotCheck(youtube ? YOUTUBE_TRIES : [{}], async extra => {
    const options = { ...base, ...extra };
    const info = await ytdlp(url, {
      ...options,
      dumpSingleJson: true,
      noWarnings: true,
      noPlaylist: true,
      skipDownload: true,
      socketTimeout: 20
    }, { timeout: 60000, windowsHide: true });
    return { info, options };
  });
  if (youtube) {
    options.loadInfoJson = path.join(workDir, 'info.json');
    fs.writeFileSync(options.loadInfoJson, JSON.stringify(info));
  }
  return { info, options };
}

// Turns a download into the kind of MP4 WhatsApp handles: H.264 picture, plain AAC sound and
// the index at the front. Facebook and some other sites can serve the sound as a separate
// file, so that is fetched when the video is silent.
async function prepareVideo(url, dir, video, options) {
  let source = video;
  let sound = await inspect(video);
  const { picture } = sound;
  console.log('🎞️ Video picture:', picture || 'no video stream');
  console.log('🎚️ Video sound:', sound.stream || 'no audio stream', '| peak dB:', sound.peak);
  if (!sound.audible) {
    try {
      await ytdlp(url, {
        ...options,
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
    const { info, options } = await lookUp(url, dir);
    if (info.duration && info.duration > 600) throw new Error('විනාඩි 10ට වැඩි videos download කරන්න බැහැ.');
    const choice = YOUTUBE_HOSTS.includes(new URL(url).hostname)
      ? { format: YOUTUBE_VIDEO_FORMAT, ffmpegLocation: ffmpegPath }
      : { format: OTHER_VIDEO_FORMAT };
    const report = await ytdlp(url, {
      ...options,
      ...choice,
      noWarnings: true,
      noPlaylist: true,
      noPart: true,
      maxFilesize: '45M',
      mergeOutputFormat: 'mp4',
      output,
      restrictFilenames: true,
      socketTimeout: 20
    }, { timeout: 180000, windowsHide: true });

    // A "name.f137.mp4" file is a picture or sound piece that was never joined, not a video.
    const files = fs.readdirSync(dir).filter(name => !name.endsWith('.part') && !/\.f\d+(-\w+)?\.\w+$/.test(name) && fs.statSync(path.join(dir, name)).isFile());
    if (!files.length) {
      if (/larger than max-filesize/.test(String(report))) throw new Error('Video එක 45MB සීමාව ඉක්මවලා.');
      throw new Error('Video file එක ලැබුණේ නැහැ. Link එක private/unsupported වෙන්න පුළුවන්.');
    }
    let file = path.join(dir, files[0]);
    let muted = false;
    if (!/\.(jpe?g|png|webp|gif|heic)$/i.test(file)) ({ file, muted } = await prepareVideo(url, dir, file, options));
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
    const { info, options } = await lookUp(url, dir);
    if (info.duration && info.duration > 600) throw new Error('විනාඩි 10ට වැඩි audio download කරන්න බැහැ.');
    await ytdlp(url, {
      ...options,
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
  if (!term) return '💡 *භාවිතය:* .music [song / artist name]';
  if (term.length > 100) return 'Song name එක අකුරු 100කට අඩුවෙන් දෙන්න.';
  const result = await ytdlp('ytsearch5:' + term, {
    dumpSingleJson: true,
    flatPlaylist: true,
    noWarnings: true,
    skipDownload: true
  }, { timeout: 60000, windowsHide: true });
  const entries = (result.entries || []).slice(0, 5);
  if (!entries.length) return '🎵 ඒ නමට music results හමු වුණේ නැහැ.';
  return '🎵 ' + fancy('Music Search') + '\n\n' + entries.map((item, index) => {
    const id = item.id || '';
    const url = item.url?.startsWith('http') ? item.url : 'https://www.youtube.com/watch?v=' + id;
    return (index + 1) + '. ' + String(item.title || 'Untitled').slice(0, 100) + '\n' + url;
  }).join('\n\n') + '\n\n⚠️ Download කරන්න අයිතිය/අවසර ඇති content පමණක් භාවිතා කරන්න.';
}

// The first search result that can be downloaded: not live and at most 10 minutes long.
function pickSong(entries) {
  return (entries || []).find(entry => entry.id && entry.live_status !== 'is_live' && entry.duration > 0 && entry.duration <= 600) || null;
}

async function findSong(query) {
  const result = await ytdlp('ytsearch5:' + query, {
    dumpSingleJson: true,
    flatPlaylist: true,
    noWarnings: true,
    skipDownload: true,
    socketTimeout: 20
  }, { timeout: 60000, windowsHide: true }).catch(error => { throw readable(error); });
  return pickSong(result.entries);
}

function cleanupDownload(dir) {
  if (dir) fs.rmSync(dir, { recursive: true, force: true });
}

module.exports = { downloadVideo, downloadAudio, searchMusic, findSong, pickSong, cleanupDownload, validateUrl, retryBotCheck, cookieFileText };
