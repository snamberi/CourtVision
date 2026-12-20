import type { Release } from './whatsNew.ts';

// Stable sequence key for the What's New popup, following Update 50.
export const UPDATE_50_1: Release = {
  id: '2027-07-08',
  number: 50.1,
  title: 'Update 50.1 — A simpler CourtVision',
  theme: 'court',
  items: [
    '**Simpler menus.** The main menu, Franchise, Career, Arcade, and community pages share a layout. Find league settings, team management, trades, and draft tools with fewer clicks. Dialogs and confirmations follow the same layout on phones and desktops.',
    '**Redrawn players.** Players have new faces, hairstyles, uniforms, and shoes drawn on a native 96×96 grid. Closet previews show accessories on the updated player and use whole screen pixels for each art cell. Jersey numbers use lighter or darker lettering when team colors are hard to read.',
    '**A shorter theme list.** Three starter themes are available right away. Seasonal and developer themes keep their existing access rules.',
    '**Sign-in and GM names.** Sign in with Google or request an email link. New players can choose their GM name before entering the game.',
    '**Feedback & Support and Community Polls.** Send a message or vote directly from the main menu. Messages and poll results go to the Dev Panel.',
    '**Account giveaways.** The owner can send coins, gems, spins, relics, and cosmetics to accounts registered when a giveaway is published. Claim your rewards from Gifts after signing in.',
    '**Seasonal event art and spins.** Events get their own artwork, decorations, and effects on the main menu and event pages. Relic spins get new reveal animations.',
    '**Create Anything and Career controls.** Start a new career in **Career → Create Anything** and tap the **Prime Overall** rating at the top of the builder. This reveals the **500** preset and raises the cap on individual rating sliders from 120 to 500. God Mode tiers and the mode that multiplies stat averages by five each season are available in Create Anything. Career simulation lets you turn automatic retirement on or off.',
    '**Dev Panel.** The glass-style dashboard makes player activity, playtime, and economy metrics easier to read. Developer titles appear next to player names across the community. The owner can schedule stacking Luck, XP, Gem, and Coin boosts for individual players or the whole community, including during seasonal events.',
  ],
};
