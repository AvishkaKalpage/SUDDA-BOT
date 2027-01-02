const OpenAI = require('openai');
const { botName } = require('./config');
const { geminiKey, textModel, textOf, generate } = require('./gemini');

const SYSTEM_PROMPT = `You are ${botName}, a helpful assistant inside WhatsApp. Reply in the language of the user's message; when they write Sinhala in English letters, reply in Sinhala script. Keep answers short and clear. Write plain text without headings or tables.`;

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

async function askGemini(turns, question) {
  return textOf(await generate(textModel(), {
    system_instruction: { parts: [{ text: SYSTEM_PROMPT }] },
    contents: [
      ...turns.flatMap(turn => [
        { role: 'user', parts: [{ text: turn.question }] },
        { role: 'model', parts: [{ text: turn.answer }] }
      ]),
      { role: 'user', parts: [{ text: question }] }
    ],
    generationConfig: { maxOutputTokens: 2048 }
  }));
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
  const gemini = !!geminiKey();
  const client = gemini ? null : getClient();
  if (!gemini && !client) return '⚙️ AI chat එකට Railway Variables වල GEMINI_API_KEY එක (free) add කරන්න ඕන.';
  const question = prompt.trim().slice(0, 6000);
  if (!question) return '💡 *භාවිතය:* .ai ඔයාගේ ප්‍රශ්නය';
  const turns = recall(chatId);
  const answer = gemini ? await askGemini(turns, question) : await askOpenAI(client, turns, question);
  if (!answer) return '⚠️ ඒකට answer එකක් දෙන්න බැරි වුණා. වෙන විදියකට අහලා බලන්න.';
  memory.set(chatId, { at: Date.now(), turns: [...turns, { question, answer }].slice(-MEMORY_TURNS) });
  return forWhatsApp(answer);
}

// The free image model understands English best, so Sinhala and Singlish requests are rewritten.
async function englishPrompt(prompt) {
  if (!geminiKey()) return prompt;
  try {
    return textOf(await generate(textModel(), {
      system_instruction: { parts: [{ text: 'Rewrite the request as a short English prompt for an image generator. It may be in Sinhala, or in Sinhala written with English letters. Reply with the prompt only.' }] },
      contents: [{ role: 'user', parts: [{ text: prompt }] }]
    })) || prompt;
  } catch {
    return prompt;
  }
}

// Pollinations draws for free without a key: one picture every 45 seconds, with a small logo.
async function drawFree(prompt) {
  const url = 'https://image.pollinations.ai/prompt/' + encodeURIComponent(prompt.slice(0, 800)) +
    '?width=768&height=768&seed=' + Math.floor(Math.random() * 1e6);
  const send = () => fetch(url, { signal: AbortSignal.timeout(120000) })
    .catch(error => { throw new Error('Image service එකට සම්බන්ධ වෙන්න බැහැ. ටිකකින් ආයෙත් try කරන්න.', { cause: error }); });

  let response = await send();
  // It says how long to wait when it is busy; a short wait is worth one more try.
  if (response.status === 402 || response.status === 429 || response.status >= 500) {
    const seconds = Number(response.headers.get('retry-after') || 10);
    if (seconds <= 60) {
      await new Promise(resolve => setTimeout(resolve, seconds * 1000));
      response = await send();
    }
  }
  if (!response.ok || !/^image\//.test(response.headers.get('content-type') || '')) {
    console.error('Image request failed:', response.status, (await response.text()).slice(0, 300));
    if (response.status === 402 || response.status === 429) throw new Error('Free image limit එක පිරිලා. විනාඩියකින් විතර ආයෙත් try කරන්න.');
    throw new Error('Image එක හදන service එක දැන් වැඩ කරන්නේ නැහැ. ටිකකින් ආයෙත් try කරන්න.');
  }
  return Buffer.from(await response.arrayBuffer());
}

// Draws with OpenAI when the owner has added a key for it, and for free otherwise.
async function imagine(prompt) {
  if (!prompt.trim()) throw new Error('*භාවිතය:* .imagine image description');
  const client = getClient();
  if (!client) return drawFree(await englishPrompt(prompt.trim().slice(0, 500)));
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
