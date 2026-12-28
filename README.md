# SUDDA BOT

WhatsApp multi-purpose bot foundation using Node.js and Baileys.

## Included in this first commit
- QR login and reconnect handling
- Interactive button-based main menu and category navigation
- Sticker, media, AI, downloads, utilities, group, Sinhala voice, music, story, premium and owner menu sections
- Basic .ping, .about and .help commands

## Setup
1. Install Node.js 22 or newer.
2. Clone this repository and run npm install.
3. Copy .env.example to .env.
4. Set OWNER_NUMBER to your WhatsApp number with country code, digits only.
5. Run npm start and scan the QR shown in the terminal.

## Important
The menu and navigation foundation is implemented. Individual media tools, download providers, AI integrations, database-backed premium membership, group automation and Sinhala voice processing still require their respective APIs/services and are not implemented yet.

Baileys is an unofficial WhatsApp Web library. WhatsApp may change compatibility or restrict accounts. Use a separate number and follow applicable platform terms. Never share .env or the auth_info folder.
