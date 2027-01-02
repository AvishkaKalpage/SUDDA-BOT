const OpenAI = require('openai');
const { botName } = require('./config');

const SYSTEM_PROMPT = `You are ${botName}, a helpful assistant inside WhatsApp. Reply in the language of the user's message; when they write Sinhala in English letters, reply in Sinhala script. Keep answers short and clear. Write plain text without headings or tables.`;
const UNAVAILABLE = 'AI service එකට දැන් සම්බන්ධ වෙන්න බැහැ. ටිකකින් ආයෙත් try කරන්න.';

// A short memory of each chat, so that follow-up questions make sense. It is lost on restart.
const MEMORY_TURNS = 5;
const MEMORY_TIMEOUT = 30 * 60 * 1000;
const memory = new Map();

function recall(chatId) {
  const chat = memory.get(chatId);
  return chat && Date.now() - chat.at < MEMORY_TIMEOUT ? chat.turns : [];
}

function getClient() {
  if (!process.env.OPENAI_API_KEY) return null;
  return new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
}

// Google's Gemini API has a free tier, so it answers .ai when GEMINI_API_KEY is set.
async function askGemini(key, turns, question) {
  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const body = JSON.stringify({
    system_instruction: { parts: [{ text: SYSTEM_PROMPT }] },
    contents: [
      ...turns.flatMap(turn => [
        { role: 'user', parts: [{ text: turn.question }] },
        { role: 'model', parts: [{ text: turn.answer }] }
      ]),
      { role: 'user', parts: [{ text: question }] }
    ],
    generationConfig: { maxOutputTokens: 2048 }
  });
  const send = () => fetch('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
    body,
    signal: AbortSignal.timeout(60000)
  }).catch(error => { throw new Error(UNAVAILABLE, { cause: error }); });

  let response = await send();
  // The model is sometimes overloaded for a moment.
  if (response.status >= 500) {
    await new Promise(resolve => setTimeout(resolve, 2000));
    response = await send();
  }
  if (!response.ok) {
    const detail = await response.text();
    console.error('Gemini request failed:', response.status, detail.slice(0, 500));
    if (response.status === 429) throw new Error('AI free limit එක ඉවරයි. විනාඩියකින් ආයෙත් try කරන්න; එතකොටත් බැරි නම් හෙට.');
    if (response.status === 401 || response.status === 403 || /API key not valid/i.test(detail)) {
      throw new Error('GEMINI_API_KEY එක වැඩ කරන්නේ නැහැ. Railway Variables වල key එක check කරන්න.');
    }
    throw new Error(UNAVAILABLE);
  }
  const data = await response.json();
  const parts = data.candidates?.[0]?.content?.parts || [];
  return parts.filter(part => !part.thought).map(part => part.text || '').join('').trim();
}

async function askOpenAI(client, turns, question) {
  const response = await client.chat.completions.create({
    model: process.env.OPENAI_CHAT_MODEL || 'gpt-4o-mini',
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      ...turns.flatMap(turn => [{ role: 'user', content: turn.question }, { role: 'assistant', content: turn.answer }]),
      { role: 'user', content: question }
    ],
    max_tokens: 700
  });
  return response.choices[0]?.message?.content?.trim() || '';
}

// WhatsApp marks bold with one asterisk and has no headings.
function forWhatsApp(text) {
  return text
    .replace(/^#{1,6}\s+(.*)$/gm, (_line, heading) => '*' + heading.replace(/\*/g, '') + '*')
    .replace(/\*\*(.+?)\*\*/g, '*$1*');
}

async function askAI(prompt, chatId) {
  const geminiKey = (process.env.GEMINI_API_KEY || '').replace(/["'\s]/g, '');
  const client = geminiKey ? null : getClient();
  if (!geminiKey && !client) return '⚙️ AI chat එකට Railway Variables වල GEMINI_API_KEY එක (free) add කරන්න ඕන.';
  const question = prompt.trim().slice(0, 6000);
  if (!question) return 'භාවිතය: .ai ඔයාගේ ප්‍රශ්නය';
  const turns = recall(chatId);
  const answer = geminiKey ? await askGemini(geminiKey, turns, question) : await askOpenAI(client, turns, question);
  if (!answer) return '⚠️ ඒකට answer එකක් දෙන්න බැරි වුණා. වෙන විදියකට අහලා බලන්න.';
  memory.set(chatId, { at: Date.now(), turns: [...turns, { question, answer }].slice(-MEMORY_TURNS) });
  return forWhatsApp(answer);
}

async function imagine(prompt) {
  const client = getClient();
  if (!client) throw new Error('OPENAI_API_KEY is not configured');
  if (!prompt.trim()) throw new Error('භාවිතය: .imagine image description');
  const response = await client.images.generate({
    model: process.env.OPENAI_IMAGE_MODEL || 'gpt-image-1',
    prompt: prompt.slice(0, 1000),
    size: '1024x1024'
  });
  const item = response.data?.[0];
  if (item?.b64_json) return Buffer.from(item.b64_json, 'base64');
  if (item?.url) {
    const res = await fetch(item.url);
    if (!res.ok) throw new Error('Image download failed');
    return Buffer.from(await res.arrayBuffer());
  }
  throw new Error('No image returned');
}
module.exports = { askAI, imagine };
