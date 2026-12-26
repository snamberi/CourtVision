/*
 * Friend invite links (made and checked by server/social.ts). An opened invite waits on this device until it is
 * answered: signing in by email can come back in another tab.
 */
export const INVITE_LINK = /^#\/friends\/join\/([A-Za-z0-9_-]{48})$/;
const KEY = 'courtvision-friend-invite';
export const inviteUrl = (code: string, origin = location.origin) => `${origin}/#/friends/join/${code}`;
export function holdInvite(code: string | null): void { try { if (code) localStorage.setItem(KEY, code); else localStorage.removeItem(KEY); } catch { /* storage blocked */ } }
export function heldInvite(): string | null { try { return localStorage.getItem(KEY); } catch { return null; } }
