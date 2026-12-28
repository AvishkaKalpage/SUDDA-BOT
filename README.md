# SUDDA BOT

WhatsApp multi-purpose bot foundation using Node.js and Baileys.

## Implemented
- QR login and reconnect handling
- Interactive WhatsApp list-button menus with numbered-text fallback (`0` returns Home if buttons are unavailable)
- Image to sticker: send image with caption \`.sticker\`, or reply to image with \`.sticker\`
- Short video to animated sticker: send video with caption \`.sticker\` (up to 8 seconds; output trimmed to 6 seconds)
- Sticker to PNG: reply to a sticker with \`.toimg\`
- AI chat: \`.ai your question\` (requires OpenAI API key)
- AI image generation: \`.imagine describe your image\` (requires OpenAI API key)
- Calculator: \`.calc (25+5)*4\`
- QR image: \`.qr your text or URL\`
- Video downloader: `.dl [public video URL]` (YouTube, Instagram, Facebook, TikTok; maximum 10 minutes / 45 MB)
- Current weather: \`.weather Colombo\`
- Group admin commands: \`.antilink on/off\`, \`.welcome on/off\`, \`.kick\`, \`.promote\`, \`.demote\`
- Auto reply: \`.setreply trigger | reply text\`, then \`.autoreply on\` / \`.autoreply off\`
- Basic \`.ping\`, \`.about\` and \`.help\`

## Setup
1. Install Node.js 22 or newer.
2. Clone this repository and run \`npm install\`.
3. Copy \`.env.example\` to \`.env\`.
4. Set \`OWNER_NUMBER\` to your WhatsApp number with country code, digits only.
5. Optional AI: set \`OPENAI_API_KEY\` and optionally \`OPENAI_CHAT_MODEL\` / \`OPENAI_IMAGE_MODEL\`.
6. Run \`npm start\` and scan the QR shown in the terminal.

## Notes
AI commands require an OpenAI API key and API billing/credits. Keep the key secret. Group commands require the bot to have suitable admin permissions. Group anti-link/welcome settings and auto-reply rules are stored in `data/settings.json`. On a hosted service, mount persistent storage at `/app/data` (or set `DATA_DIR`) so these settings survive restarts.

## Still to build
Premium payment processing and automatic premium-only feature gating are not implemented yet. Sinhala voice, music/audio and story downloading still need their respective APIs/services.

Baileys is an unofficial WhatsApp Web integration. WhatsApp may change compatibility or restrict accounts. Use a separate number and follow applicable platform terms. Never share \`.env\` or the \`auth_info\` folder.
