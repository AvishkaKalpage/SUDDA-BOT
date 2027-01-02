// Google's Gemini API. It has a free tier and serves the AI commands when GEMINI_API_KEY is set.
const UNAVAILABLE = 'AI service එකට දැන් සම්බන්ධ වෙන්න බැහැ. ටිකකින් ආයෙත් try කරන්න.';

function geminiKey() {
  return (process.env.GEMINI_API_KEY || '').replace(/["'\s]/g, '');
}

const textModel = () => process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
const textOf = parts => parts.map(part => part.text || '').join('').trim();

function failure(message, status) {
  return Object.assign(new Error(message), { status });
}

// Sends one generateContent request and returns the parts of the answer.
async function generate(model, body, timeout = 60000) {
  const send = () => fetch('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': geminiKey() },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeout)
  }).catch(error => { throw new Error(UNAVAILABLE, { cause: error }); });

  let response = await send();
  // A model is sometimes overloaded for a moment.
  if (response.status >= 500) {
    await new Promise(resolve => setTimeout(resolve, 2000));
    response = await send();
  }
  if (!response.ok) {
    const detail = await response.text();
    console.error('Gemini request failed:', model, response.status, detail.slice(0, 500));
    if (response.status === 429) throw failure('AI free limit එක ඉවරයි. විනාඩියකින් ආයෙත් try කරන්න; එතකොටත් බැරි නම් හෙට.', 429);
    if (response.status === 401 || response.status === 403 || /API key not valid/i.test(detail)) {
      throw failure('GEMINI_API_KEY එක වැඩ කරන්නේ නැහැ. Railway Variables වල key එක check කරන්න.', response.status);
    }
    throw failure(UNAVAILABLE, response.status);
  }
  const data = await response.json();
  return (data.candidates?.[0]?.content?.parts || []).filter(part => !part.thought);
}

module.exports = { geminiKey, textModel, textOf, generate };
