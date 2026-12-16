# Company site

Static site (no build): `index.html` (home), `login.html`, `account.html`.
Accounts are the store's Supabase project, so one login works on both sites.

## Settings
`assets/config.js`: company name, `STORE_URL` (the store's address), `DISCORD_INVITE`.

## Deploy (Vercel)
New Vercel project from this repo → Root Directory: `company` → Framework: Other. No build command.

## Supabase (Authentication)
1. Providers → **Discord**: enable, paste Client ID and Secret from
   https://discord.com/developers/applications (OAuth2). In Discord, add the redirect
   `https://czuqcewdobkobohavbwo.supabase.co/auth/v1/callback`.
2. Providers → **Google**: same idea with a Google Cloud OAuth client, same callback URL.
3. URL Configuration → Redirect URLs: add `https://worlex-group.vercel.app/account.html` (or your own domain later).
4. (Optional) To let users link Discord/Google to an existing account from the account page,
   turn on **Manual linking**. Logins with the same verified email are linked automatically.

## Store (Vercel env of the store project)
`CORS_ORIGINS=https://worlex-group.vercel.app` (already set) so the account page can show Wallet, library,
receipts and ProxVoice status. Redeploy the store after setting it.
