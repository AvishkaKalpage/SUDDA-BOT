const OpenAI = require('openai');
const { botName } = require('./config');

function getClient() {
  if (!process.env.OPENAI_API_KEY) return null;
  return new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
}

async function askAI(prompt) {
  const client = getClient();
  if (!client) return '⚙️ AI භාවිතා කරන්න Owner විසින් OPENAI_API_KEY එක Railway Variables වලට එකතු කළ යුතුයි.';
  if (!prompt.trim()) return 'භාවිතය: .ai ඔයාගේ ප්‍රශ්නය';
  const response = await client.chat.completions.create({
    model: process.env.OPENAI_CHAT_MODEL || 'gpt-4o-mini',
    messages: [
      { role: 'system', content: 'You are SUDDA BOT, a helpful WhatsApp assistant. Reply in the language the user uses, especially Sinhala. Keep answers concise and clear.' },
      { role: 'user', content: prompt.slice(0, 6000) }
    ],
    max_tokens: 700
  });
  return response.choices[0]?.message?.content?.trim() || 'AI response එකක් ලැබුණේ නැහැ.';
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
