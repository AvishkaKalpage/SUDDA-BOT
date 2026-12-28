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

Do not put quotation marks around the values.

## 3. Add persistent storage before pairing
Add a Railway Volume and mount it at:
`/app/auth_info`

This folder stores the WhatsApp login session. Without persistent storage, a redeploy/restart can lose the session and require scanning the QR again. Never publish or share this folder.

## 4. Deploy and pair
Deploy the service and open its deployment logs. The QR code should appear in the logs. In WhatsApp, open **Linked devices** → **Link a device** and scan the QR.

If the QR is not readable in Railway logs, use Railway's shell/console to run the app in an interactive environment or pair locally first, then securely transfer the session into the mounted volume. Never paste session credentials into chat or commit them to GitHub.

## Notes
- Railway usage and pricing can change; check the current plan and usage limits before deploying.
- Baileys is an unofficial WhatsApp Web integration. WhatsApp may change compatibility or restrict accounts. Use a separate number and follow WhatsApp's terms.
- The current repository provides the menu/navigation foundation. Individual download, AI, media, group automation, premium database and voice features still need implementation and API credentials.
