# SUDDA BOT

A multi-purpose WhatsApp bot built with Node.js and Baileys.

## Features

- `.menu`: a WhatsApp list menu that groups every command into seven categories (Download & Music, Sticker, AI & Voice, Tools, Group, Auto Reply, Premium & Owner), with a numbered-text fallback.
- Image/video sticker maker and sticker-to-PNG conversion.
- AI chat: `.ai your question` (Google Gemini, with a short memory of the chat for follow-up questions). It also understands photos (put `.ai` in the caption, or reply to the photo) and voice messages (reply with `.ai`).
- AI images: `.imagine prompt` uses the free Pollinations service (one picture every 45 seconds, with its small logo), or OpenAI when `OPENAI_API_KEY` is set.
- Sinhala text-to-speech: `.tts Sinhala text`.
- Voice/audio transcription: reply to an audio message with `.transcribe`.
- Audio tools: reply to a video with `.toaudio` (MP3) or `.tovoice` (WhatsApp voice note).
- Public video downloader: `.mp4 https://...` (`.video`, `.dl` and `.download` do the same). For YouTube it picks the sharpest picture up to 720p that keeps the file under the size limit.
- Songs by name: `.song song name` finds it on YouTube and offers MP3 or MP4 buttons.
- Music search: `.music song name` returns public YouTube search links.
- MP3 extraction: `.mp3 https://...` (only download audio you own or are authorized to use).
- Story saver: `.story 947XXXXXXXX` saves the latest cached WhatsApp status from that contact; `.story [public story URL]` attempts to download a public video story.
- Calculator, QR generator and weather lookup.
- Group anti-link, welcome (off until `.welcome on`), kick, promote and demote commands.
- Per-chat auto-reply rules.
- Owner panel: `.owner`.
- Premium requests: `.premium request`; users can check `.premium status`.
- Owner premium controls: `.premium add @user [days]`, `.premium remove @user`, `.premium list`, `.premium requests`.

## Setup

1. Install Node.js 22 or newer.
2. Clone this repository and run `npm install`.
3. Copy `.env.example` to `.env`.
4. Set `OWNER_NUMBER` to the bot owner's WhatsApp number with country code, digits only.
5. For `.ai` chat, add `GEMINI_API_KEY` (a free key from [Google AI Studio](https://aistudio.google.com/apikey)). The same key serves `.tts` and `.transcribe`, and `.imagine` needs no key. `OPENAI_API_KEY` is optional and its usage may incur charges.
6. Run `npm start` and scan the QR shown in the terminal.

## Hosting

See [DEPLOY.md](DEPLOY.md) for Railway setup. Persist both the WhatsApp auth directory and `DATA_DIR` across restarts. Without persistent auth storage, the bot may need to be paired again.

## Important limitations

- Story saving only works for image/video statuses actually delivered to the bot account. The status cache is in memory, lasts up to 24 hours and is lost when the process restarts. It cannot bypass another person's status privacy settings.
- Sinhala TTS pronunciation/voice quality can vary. The free Gemini voices have a small daily limit, and the free image service is best-effort.
- Premium requests and manual owner grants are implemented, but payment collection and automatic premium-only feature restrictions are not.
- Music search returns YouTube links; in-chat music streaming is not included.
- Downloaders support public links only, with a 10-minute and 45 MB limit. Private/login-only content is not supported. Only download content you have permission to use.
- Baileys is an unofficial WhatsApp Web integration. WhatsApp may change compatibility or restrict accounts. Use a separate number and follow applicable platform terms.

## Tests

Run `npm test` to execute the automated menu, downloader validation, owner-panel, premium and story-command tests.
