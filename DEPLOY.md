# Deploy SUDDA BOT on Railway

## 1. Create the service
1. Sign in to Railway.
2. Choose **New Project** → **Deploy from GitHub repo**.
3. Select `AvishkaKalpage/SUDDA-BOT`.
4. Railway should detect the Node.js project and use the included `railway.json`.

## 2. Set variables
In the Railway service, open **Variables** and add:
- `BOT_NAME` = `SUDDA BOT`
- `OWNER_NUMBER` = your WhatsApp number with country code, digits only (example format: `947XXXXXXXX`)
- `PREFIX` = `.`
- Optional `AUTH_DIR` = `/app/auth_info` (set this when using a mounted volume; the default is `auth_info`)
- Optional `DATA_DIR` = `/app/data` (the default is `data`)

Do not put quotation marks around the values.

## 3. Add persistent storage before pairing
Add persistent storage for both folders. You can mount one Railway Volume at `/app` (recommended), or configure storage so these paths persist:
- `/app/auth_info` — WhatsApp login session
- `/app/data` — group and auto-reply settings

This folder stores the WhatsApp login session. Without persistent storage, a redeploy/restart can lose the session and require scanning the QR again. Never publish or share this folder.

## 4. Deploy and pair
Deploy the service and open its deployment logs. The QR code should appear in the logs. In WhatsApp, open **Linked devices** → **Link a device** and scan the QR.

If the QR is not readable in Railway logs, use Railway's shell/console to run the app in an interactive environment or pair locally first, then securely transfer the session into the mounted volume. Never paste session credentials into chat or commit them to GitHub.

## Menu and tests
The WhatsApp menu sends a native interactive list button where supported and includes numbered replies as a fallback. Send `menu` or `.menu` to open it; choose a button or reply with the displayed number, and send `0` to return Home. Run `npm test` to execute the automated menu and URL-validation tests.

## Notes
- Railway usage and pricing can change; check the current plan and usage limits before deploying.
- Baileys is an unofficial WhatsApp Web integration. WhatsApp may change compatibility or restrict accounts. Use a separate number and follow WhatsApp's terms.
- Group settings, auto-reply rules and manual premium records are persisted in `data/settings.json`; story status cache is memory-only and is lost on restart. Voice/TTS/transcription commands need `OPENAI_API_KEY`; optional `OPENAI_TTS_MODEL`, `OPENAI_TTS_VOICE` and `OPENAI_TRANSCRIBE_MODEL` variables can select models. Music catalogue search/streaming and premium payment processing are not included. keep `/app/data` on persistent storage. The video downloader uses `youtube-dl-exec` / yt-dlp. `nixpacks.toml` installs Python 3.11 for the downloader build; deployment needs internet access to fetch the yt-dlp binary. AI commands require the OpenAI API key. Other download providers, premium membership and voice features are not implemented yet.
