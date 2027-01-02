const fs = require('node:fs/promises');
const fsSync = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const OpenAI = require('openai');
const ffmpegPath = require('ffmpeg-static');
const { geminiKey, textModel, textOf, generate } = require('./gemini');

const MAX_AUDIO_BYTES = 20 * 1024 * 1024;
const MAX_VIDEO_BYTES = 50 * 1024 * 1024;

function client() {
  if (!process.env.OPENAI_API_KEY) throw new Error('OPENAI_API_KEY is not configured');
  return new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
}

function quotedMedia(msg) {
  const context = msg.message?.extendedTextMessage?.contextInfo;
  if (!context?.quotedMessage) return msg;
  return {
    key: { remoteJid: msg.key.remoteJid, id: context.stanzaId, participant: context.participant },
    message: context.quotedMessage
  };
}

function runFfmpeg(args) {
  return new Promise((resolve, reject) => {
    const child = spawn(ffmpegPath, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    child.stderr.on('data', chunk => { stderr += chunk.toString(); });
    child.on('error', reject);
    child.on('close', code => code === 0 ? resolve() : reject(new Error(stderr.slice(-1000) || 'FFmpeg failed')));
  });
}

// Speech as the AI services like it: small mono MP3, 30 minutes at most.
async function withSpeechFile(buffer, use) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'sudda-speech-'));
  const file = path.join(dir, 'speech.mp3');
  try {
    const raw = path.join(dir, 'source.bin');
    await fs.writeFile(raw, buffer);
    await runFfmpeg(['-y', '-i', raw, '-vn', '-ac', '1', '-ar', '16000', '-codec:a', 'libmp3lame', '-b:a', '32k', '-t', '1800', file]);
    return await use(file);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

// Gemini returns a WAV file or bare samples; WhatsApp gets an MP3 either way.
async function speechToMp3({ data, mimeType }) {
  const bytes = Buffer.from(data, 'base64');
  const wav = bytes.subarray(0, 4).toString('latin1') === 'RIFF';
  const rate = /rate=(\d+)/.exec(mimeType || '')?.[1] || '24000';
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'sudda-tts-'));
  const input = path.join(dir, 'speech.in');
  const output = path.join(dir, 'speech.mp3');
  try {
    await fs.writeFile(input, bytes);
    await runFfmpeg(['-y', ...(wav ? [] : ['-f', 's16le', '-ar', rate, '-ac', '1']), '-i', input, '-codec:a', 'libmp3lame', '-b:a', '96k', output]);
    return await fs.readFile(output);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

// Each free voice model has its own small daily limit, so the next takes over when one is used up.
async function geminiSpeech(text) {
  const models = (process.env.GEMINI_TTS_MODEL || 'gemini-3.8-flash-lite-tts,gemini-3.8-flash-tts').split(',');
  let failed;
  for (const model of models) {
    try {
      const parts = await generate(model.trim(), {
        contents: [{ role: 'user', parts: [{ text }] }],
        generationConfig: {
          responseModalities: ['AUDIO'],
          speechConfig: { voiceConfig: { voice: process.env.GEMINI_TTS_VOICE || 'Kore' } }
        }
      }, 120000);
      const audio = parts.find(part => part.inlineData)?.inlineData;
      if (!audio) throw new Error('Voice එක හදන්න බැරි වුණා. වෙන text එකක් දාලා බලන්න.');
      return await speechToMp3(audio);
    } catch (error) {
      if (error.status !== 429 && error.status !== 404) throw error;
      failed = error;
    }
  }
  throw failed;
}

async function tts(text) {
  if (!text?.trim()) throw new Error('*භාවිතය:* .tts ඔබට ඇසීමට අවශ්‍ය වාක්‍යය');
  if (text.length > 1200) throw new Error('TTS සඳහා අකුරු 1200කට අඩු text එකක් දෙන්න.');
  if (geminiKey()) return geminiSpeech(text);
  const response = await client().audio.speech.create({
    model: process.env.OPENAI_TTS_MODEL || 'gpt-4o-mini-tts',
    voice: process.env.OPENAI_TTS_VOICE || 'alloy',
    input: text,
    instructions: 'Speak clearly and naturally. The input may be in Sinhala.'
  });
  return Buffer.from(await response.arrayBuffer());
}

async function transcribe(sock, msg) {
  const source = quotedMedia(msg);
  const content = source.message || {};
  const media = content.audioMessage || content.documentMessage;
  if (!media) throw new Error('Voice/audio message එකකට reply කරලා .transcribe යවන්න.');
  const { downloadMediaMessage } = await import('@whiskeysockets/baileys');
  const buffer = await downloadMediaMessage(source, 'buffer', {}, {
    logger: console,
    reuploadRequest: sock.updateMediaMessage
  });
  if (!Buffer.isBuffer(buffer) || !buffer.length || buffer.length > MAX_AUDIO_BYTES) {
    throw new Error('Audio file එක හිස් හෝ 20MB සීමාව ඉක්මවලා.');
  }
  return withSpeechFile(buffer, async file => {
    if (geminiKey()) {
      const text = textOf(await generate(textModel(), {
        contents: [{ role: 'user', parts: [
          { inline_data: { mime_type: 'audio/mp3', data: (await fs.readFile(file)).toString('base64') } },
          { text: 'Transcribe the speech in this audio exactly, in the language that is spoken, writing Sinhala in Sinhala script. Reply with the transcript only.' }
        ] }],
        generationConfig: { maxOutputTokens: 16384 }
      }, 180000));
      return text || 'කථාව හඳුනාගන්න බැරි වුණා.';
    }
    const result = await client().audio.transcriptions.create({
      file: fsSync.createReadStream(file),
      model: process.env.OPENAI_TRANSCRIBE_MODEL || 'whisper-1'
    });
    return result.text?.trim() || 'කථාව හඳුනාගන්න බැරි වුණා.';
  });
}

async function toAudio(sock, msg) {
  const source = quotedMedia(msg);
  const media = source.message?.videoMessage;
  if (!media) throw new Error('Video එකකට reply කරලා .toaudio යවන්න.');
  const { downloadMediaMessage } = await import('@whiskeysockets/baileys');
  const buffer = await downloadMediaMessage(source, 'buffer', {}, {
    logger: console,
    reuploadRequest: sock.updateMediaMessage
  });
  if (!Buffer.isBuffer(buffer) || buffer.length > MAX_VIDEO_BYTES) throw new Error('Video එක 50MB සීමාව ඉක්මවලා.');
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'sudda-audio-'));
  const input = path.join(dir, 'input.mp4');
  const output = path.join(dir, 'audio.mp3');
  try {
    await fs.writeFile(input, buffer);
    await runFfmpeg(['-y', '-i', input, '-vn', '-codec:a', 'libmp3lame', '-b:a', '128k', '-t', '600', output]);
    const audio = await fs.readFile(output);
    if (audio.length > MAX_AUDIO_BYTES) throw new Error('Audio එක 20MB ඉක්මවලා.');
    return audio;
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

async function asVoiceNote(mp3) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'sudda-ptt-'));
  const input = path.join(dir, 'input.mp3');
  const output = path.join(dir, 'voice.ogg');
  try {
    await fs.writeFile(input, mp3);
    await runFfmpeg(['-y', '-i', input, '-c:a', 'libopus', '-b:a', '48k', '-vbr', 'on', '-compression_level', '10', '-application', 'voip', '-f', 'ogg', output]);
    return await fs.readFile(output);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

module.exports = { tts, transcribe, toAudio, asVoiceNote, withSpeechFile };
