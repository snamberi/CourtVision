# Email sign-in links

A link works in any browser or device, once. Opening it signs nobody in: the page asks, and the player presses **Sign in**.

| Piece | Where |
| --- | --- |
| Reading what a sign-in brings back, and taking it out of the address | `src/cloud/authCallback.ts`, `captureLink.ts` (first import of `main.tsx`) |
| Asking for the email | `signInWithEmail` in `src/cloud/account.ts` |
| Finishing the link, in the right place on the device | `finishEmailLink` in `src/cloud/accountSwitch.ts` |
| The windows | `EmailLinkDialog` in `src/components/cloud/CloudRoot.tsx`, `SignInDialog` in `SignIn.tsx` |
| Our email templates | `supabase/templates/` |

## Two kinds of link

**Supabase's own link** (what its standard emails contain). Supabase checks it, uses it up and sends the player to
`/?signin=email#access_token=…`. The email is asked for without PKCE, so no browser is needed that holds a secret. The page
takes the sign-in out of the address before anything else runs, keeps it in this tab's `sessionStorage`, and on **Sign in**
asks the server whether it is still open and renews it. The copy a browser's history may hold is of no use after that.
A mail scanner that opens the link uses it up. The player then gets a page with a button for a new one.

**Our own link** (`/?token_hash=…`, from the templates). The page calls `verifyOtp` with the token hash when the player
presses **Sign in**, and nothing is used up before. A scanner can open it as often as it likes.

Google and Discord are unchanged: they use PKCE and come back with `?code=…`, in the browser they started from.

## Switching to our templates

Supabase doesn't let a free project made after June 3, 2026 change its templates while it uses the built-in sender, which
also stops at 2 emails an hour for the whole game. So the game needs an email service of its own first.

1. **Resend** (free: 100 emails a day, 3,000 a month): make an account, add the domain `courtvisiongame.com`, add the DNS
   records it shows in Cloudflare, and wait until it says Verified. Leave click and open tracking off: it rewrites links.
2. Resend > **API Keys**: make one with "Sending access" for that domain.
3. Supabase > **Authentication** > **Emails** > **SMTP Settings**: turn on custom SMTP. Sender email
   `signin@courtvisiongame.com`, sender name `Court Vision`, host `smtp.resend.com`, port `465`, username `resend`, password:
   the API key. Save. The limit becomes 30 emails an hour (**Authentication** > **Rate Limits**).
4. Supabase > **Authentication** > **Emails** > **Templates**:
   - **Confirm sign up**, subject `Your sign-in link`: paste `supabase/templates/confirm_sign_up.html`.
   - **Magic link or OTP**, the same subject: paste `supabase/templates/magic_link.html`.
   A new address gets the first one, a known address the second.
5. Ask for a link and open it on another device.

The templates use our link only when the request came from `https://courtvisiongame.com/?signin=email`. Everything else keeps
Supabase's own link: a tab with an older version of the game, a preview address, and DragonVision, which shares this
project. So the order doesn't matter, and taking the templates out again breaks nothing.

## Rules

- Never sign in the browser that asked because somebody opened the link. A scanner opens links too, and anyone can type a
  player's address.
- Keep the template's address in step with `EMAIL_RETURN` (a test checks it).
