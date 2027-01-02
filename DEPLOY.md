# Deploy SUDDA BOT on Railway

## 1. Create the service

1. Sign in to Railway.
2. Select **New Project** → **Deploy from GitHub repo**.
3. Choose `AvishkaKalpage/SUDDA-BOT`.
4. Let Railway build the Node.js service using the repository configuration.

## 2. Configure variables

Add these under the service's **Variables**:

- `BOT_NAME=SUDDA BOT`
- `OWNER_NUMBER=947XXXXXXXX` (replace with the owner's WhatsApp number, country code included, digits only)
- `PREFIX=.`
- `AUTH_DIR=/app/auth_info`
- `DATA_DIR=/app/data`

For `.ai`, `.tts` and `.transcribe`, add a free Gemini key (`.imagine` works without any key):

- `GEMINI_API_KEY=your_key` from [Google AI Studio](https://aistudio.google.com/apikey). The free tier has a daily request limit, and Google may use free-tier messages to improve its products. Do not add billing to that project if it should stay free.
- Optional `GEMINI_MODEL=gemini-3.5-flash-lite`
- Optional `GEMINI_TTS_MODEL=gemini-3.8-flash-lite-tts,gemini-3.8-flash-tts` (tried in order as daily limits run out)
- Optional `GEMINI_TTS_VOICE=Kore`

To use OpenAI's paid models instead, add (`.ai`, `.tts` and `.transcribe` use them only when there is no Gemini key):

- `OPENAI_API_KEY=your_secret_key`
- Optional `OPENAI_CHAT_MODEL=gpt-4o-mini`
- Optional `OPENAI_IMAGE_MODEL=gpt-image-1`
- Optional `OPENAI_TTS_MODEL=gpt-4o-mini-tts`
- Optional `OPENAI_TTS_VOICE=alloy`
- Optional `OPENAI_TRANSCRIBE_MODEL=whisper-1`

Keep the API key private. Never commit it to GitHub or paste it into a public chat.

## 3. Add persistent storage

Before pairing WhatsApp, attach persistent storage. Configure it so these paths survive deployments and restarts:

- `/app/auth_info` — WhatsApp login credentials
- `/app/data` — group settings, auto-reply rules and premium records

Do not share or publish the auth folder. Without persistent auth storage, the bot may need to be paired again after a restart.

## 4. Deploy and pair

1. Deploy the service.
2. Open deployment logs and wait for the QR code.
3. On the WhatsApp account intended for the bot, open **Linked devices** → **Link a device**.
4. Scan the QR code.

If Railway logs do not display a scannable QR, pair locally first and transfer the auth folder securely into the persistent volume. Never paste session files into chat or commit them.

## 5. Menu and commands

Send `menu` or `.menu` to open the interactive list menu. If the WhatsApp client does not display the list button, use the numbered text fallback. Send `0` to return Home.

Run `npm test` to execute the automated tests before deploying.

## 6. When YouTube blocks downloads

YouTube often asks server addresses to "confirm you're not a bot". The bot tries up to three times. If YouTube keeps refusing, you can give it the cookies of a **spare** Google account.

On an Android phone: install Firefox, add [cookies.txt](https://addons.mozilla.org/en-US/android/addon/cookies-txt/) (by Lennon Hill), sign in to YouTube with the spare account, open `https://www.youtube.com/robots.txt`, then use the add-on's **Current Site → Copy** and continue at step 4. Do not sign out; delete Firefox's browsing data afterwards.

On a computer:

1. In a new private/incognito window, sign in to YouTube with the spare account.
2. In the same tab, open `https://www.youtube.com/robots.txt`.
3. Export the `youtube.com` cookies in Netscape `cookies.txt` format (for example with "Get cookies.txt LOCALLY" for Chrome or "cookies.txt" for Firefox; the extension must be allowed in private windows), then close the private window.
4. In Railway, open the service's **Variables**, add `YOUTUBE_COOKIES` and paste the whole file as its value.

The cookies give access to that account, and YouTube may ban an account used this way. Never use your main account, and never put the cookies in GitHub or a chat. Cookies can expire, in which case export them again.

## Notes and limitations

- Railway pricing and free usage limits can change. Check the current plan before deploying; hosting may not be free.
- The downloader uses yt-dlp and needs outbound internet access. FFmpeg is included for media conversion.
- Story saving only works for image/video statuses delivered to the bot account. The cache is memory-only and disappears on restart.
- `.ai`, TTS and transcription need a Gemini or OpenAI key. Without an OpenAI key, images come from the free Pollinations service, which receives the prompt.
- Premium requests and manual owner grants are supported. Payment processing and automatic premium-only feature restrictions are not implemented.
- Music search returns YouTube links; in-chat streaming is not included. MP3 extraction and audio conversion are supported.
- Baileys is an unofficial WhatsApp Web integration. WhatsApp may change compatibility or restrict accounts. Use a separate number and follow WhatsApp's terms.
