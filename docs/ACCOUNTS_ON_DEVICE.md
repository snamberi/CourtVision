# Up to three accounts on one device

Everything here is on the player's device. The database and the server know nothing about it.

| Piece | Where |
| --- | --- |
| Slots, putting an account away, the cut-off mark | `src/cloud/accountSlots.ts` |
| Switch, add, remove, taking in a sign-in that comes back | `src/cloud/accountSwitch.ts` |
| Buttons, list and windows | `src/components/cloud/Accounts.tsx`, `CloudRoot.tsx` |
| Tests | `src/tests/accounts.test.ts`, `accountsUI.test.tsx` |

- **Slots.** A device has slots 0, 1 and 2. Slot 0 uses the names the game always had, so a device with one account changes nothing. Slots 1 and 2 have their own databases (`courtvision-saves@1`) and their own stored sign-in (`courtvision-auth-1`).
- **localStorage** holds only the progress of the account in use. The others wait in IndexedDB (`courtvision-accounts`). Keys that belong to the device, not the account, are in `DEVICE_KEYS`. A key nobody listed counts as the account's, which is the safe side.
- **Switching:** save what is in memory, sync (12 seconds at most), put this account away and read it back, set a mark, swap, reload. If the page dies after the mark, the next page load finishes the change. If something can't be stored, nothing changes and the player is told.
- **A page belongs to the slot it was loaded with.** After a change, other open tabs stop writing and reload. A sync whose page is out of date stops.
- **Signing in** goes through a client of its own, then to the slot of that account, or to a free one. A guest's progress joins the first account that signs in, as before.
- **Signing out** ends the sign-in on this device only. The progress stays in its slot and joins that account again at its next sign-in. Someone else who signs in gets another slot.

**Adding a browser database?** Name it with `dbName()` and list it in `ACCOUNT_DBS`. A test checks this. Workers must not open databases: they can't see which account is in use.

**Going back** to a version from before 51.2: it reads slot 0's sign-in and whatever progress localStorage holds. If another account was in use, the old version sees that the progress isn't this account's and downloads the right one. Slots 1 and 2 stay on the device, unused.
