# SUDDA BOT

WhatsApp multi-purpose bot foundation using Node.js and Baileys.

## Implemented
- QR login and reconnect handling
- Interactive button menu and category navigation
- Image to sticker: send an image with caption \`.sticker\`, or reply to an image with \`.sticker\`
- Short video to animated sticker: send a video with caption \`.sticker\` (maximum 8 seconds; output trimmed to 6 seconds)
- Sticker to PNG: reply to a sticker with \`.toimg\`
- AI chat: \`.ai your question\`
- AI image generation: \`.imagine describe your image\`
- Basic \`.ping\`, \`.about\` and \`.help\`

## Setup
1. Install Node.js 22 or newer.
2. Clone this repository and run \`npm install\`.
3. Copy \`.env.example\` to \`.env\`.
4. Set \`OWNER_NUMBER\` to your WhatsApp number with country code, digits only.
5. Optional AI: set \`OPENAI_API_KEY\` and optionally \`OPENAI_CHAT_MODEL\` / \`OPENAI_IMAGE_MODEL\`.
6. Run \`npm start\` and scan the QR shown in the terminal.

## AI API and cost
AI commands require an OpenAI API key and API billing/credits. The key is a secret: configure it in the host's environment variables, never commit it to GitHub or share it in chat. Image generation may incur additional API charges.

## Still to build
Download providers, other media conversions, database-backed premium membership, group automation, auto-replies and Sinhala voice processing still need their respective APIs/services and are not implemented yet.

Baileys is an unofficial WhatsApp Web integration. WhatsApp may change compatibility or restrict accounts. Use a separate number and follow applicable platform terms. Never share \`.env\` or the \`auth_info\` folder.
