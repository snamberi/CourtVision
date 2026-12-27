# Passwords

Players log in with their **GM name or email** and a password they chose for the game. It is an extra way in: Google and email
links open the same account as before.

| Piece | Where |
| --- | --- |
| Rules for a password, saving one, "forgot", when to ask | `src/cloud/password.ts` |
| Logging in (`logIn`), and the right place on the device | `src/cloud/accountSwitch.ts` |
| The windows | `src/components/cloud/SignIn.tsx`, `Password.tsx`, `Accounts.tsx`, `AccountDetails.tsx`; which one is open: `src/cloud/signIn.ts` |
| Logging in by name | `server/login.ts` (`/api/login`), `supabase/migrations/20261227190000_password_login.sql` |
| Tests | `src/tests/password*.test.ts(x)`, `loginServer.test.ts` |

## The way in, window by window

| Window | Who sees it |
| --- | --- |
| **Welcome back** (Log in) | "Log in" anywhere, and anybody who had an account on this device. Name or email and password, then Google and email |
| **Join Court Vision** (Create account) | A guest. The same Google and email buttons, with the age box on top |
| **Continue with email**, **Check your email** | After the email button. The address, then what to do with the link |
| **Get a new link** | Somebody whose link had expired or was used already |
| **Finish logging in** | Whoever opens a link |
| **Choose your GM name** (step 1 of 2), **Create a password** (step 2 of 2, can be skipped) | A new account, right after it came in |
| **Your account** | "Account" on the Profile and in Settings, "Your account" under More: name, email, password, last sync, delete, the other saved accounts |

One word for one thing: **Log in**, **Log out**, **Create account**. What went wrong is always in the same box, above the button it is
about. The age box stops Google and email until it is ticked, and says so when a button is pressed without it.

## How it works

- **Prove first, password second.** Nobody can put a password on an address they haven't proved. An account is made with Google,
  Discord or a link by email, and then gets a GM name and a password. So making a password never sends an email.
- **By email** the browser asks Supabase directly. **By name** `/api/login` looks up the address, asks Supabase, and returns only
  the sign-in. It never returns the address, and every wrong try gets the same answer after the same time.
- **Tries by name:** 10 for one account and 40 from one connection in 15 minutes. The counts are in one small table that empties
  itself. Google, email links and the email with the password keep working meanwhile. Supabase limits tries by email itself.
- **Which accounts have one:** `user_metadata.has_password`, written together with the password. `encrypted_password` says
  nothing: Supabase fills it with a random one when a new address asks for an email link.
- **Changing it** needs the current one, unless the player came in with Google, Discord or an email link in the last 15 minutes.
  That is also how a **forgotten** one is replaced, so it needs no reset email.
- **Other devices:** Supabase ends the account's other sign-ins when a password is made or changed. Those devices keep their
  progress and ask to log in again. The window says so. Other accounts on the same device aren't touched. DragonVision shares
  these accounts, so the same goes for a sign-in there.
- **A stranger's password:** Supabase lets anyone sign up with somebody else's address and a password, unproved. Google and email
  links wipe that password. The one gap, the owner pressing the link in the stranger's own email, is closed by `dropOldPassword`.
- **Asking players without one:** a window on the main menu that can be closed. It comes back after 3, 7, 14 and then every 30 days.
- The password is never stored, logged or tracked by the game.

## Supabase settings

Authentication > Sign In / Providers > Email:

- **Confirm email**: keep it on. Off would let anyone take an address that isn't theirs.
- **Minimum password length**: 8 fits the game (it asks for 8 itself).
- **Secure password change**: works on or off. On, a player whose sign-in is older than a day comes in once more first.
- **Require current password when updating**: leave it off. Accounts that began with an email link have a random password
  nobody knows, so they couldn't choose one. The game asks for the current password itself.
