import type { Release } from './whatsNew.ts';

// Player-facing Update 51.5 notes for the What's New popup and the Updates hub.
export const UPDATE_51_5: Release = {
  id: '2027-07-21',
  number: 51.5,
  title: 'Update 51.5 — Less Scrolling',
  theme: 'court',
  items: [
    '**Random mode on one screen.** On a phone the wheel, the player it lands on and all ten skills fit on one screen. Tap a skill to take it. MyPlayer works the same way, and naming your player is shorter too.',
    '**Seasons play inside your player card.** In Career on a phone, the season’s progress takes the place of the Play button, so nothing covers it and nothing jumps.',
    '**Phones held sideways.** 82-0, League Hunt, Survival, Story, Your Career and the minigames show what you act on first, with thinner headings and no buttons over the cards.',
    '**Daily Draft skips the players who are gone.** You see who you can pick, and the ones already taken are a tap away.',
    '**Fixes.** Career’s Stats page no longer opens empty on a phone held sideways. Story Mode shows the whole scene on phones. Notes on a phone take two lines at most and leave sooner.',
  ],
};
