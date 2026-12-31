/** Opens the Play menu from a page's own button (phones). */
export const OPEN_PLAY = 'courtvision:open-play';
export const openPlay = () => window.dispatchEvent(new Event(OPEN_PLAY));
