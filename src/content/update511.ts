import type { Release } from './whatsNew.ts';

// Player-facing Update 51.1 notes for the What's New popup and the Updates hub. How it works: docs/CLOUD_SAVES.md.
export const UPDATE_51_1: Release = {
  id: '2027-07-10',
  number: 51.1,
  title: 'Update 51.1 — Lighter syncing',
  theme: 'court',
  items: [
    '**Syncing uses much less data.** When you\'re signed in, your device now downloads only the parts of your cloud progress that changed. You\'ll notice it most on a phone, and with a long list of retired careers or a big card album. Your progress works the same on every device, and nothing you\'ve earned changes.',
    '**Your Career syncs sooner.** A season you play or a relic you spin now goes to your account when you leave the game, or within five minutes. Before, it could wait until something else synced.',
    '**Two devices at once.** If your phone and PC sync at the same moment, the second one waits a few seconds and tries again, so neither one replaces the other\'s progress.',
    '**Calmer friend activity.** A friend\'s weekly score no longer jumps back to the top of your feed after every sync.',
    '**Gifts and top titles.** Gifts from the owner show up within about a minute while the game is open, and a title for a top place on the boards within about 10 minutes.',
    '**Privacy policy.** It now says that Cloudflare, which hosts the site, may keep a private copy of your cloud progress for up to 24 hours to keep syncing quick.',
  ],
};
