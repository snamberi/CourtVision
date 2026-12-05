export const MENU_DESIGNS = [
  { id: 'fieldhouse', name: 'Fieldhouse', blurb: 'Bright arena lights and hardwood courts.' },
  { id: 'blacktop', name: 'Blacktop', blurb: 'Outdoor courts and late-night street games.' },
  { id: 'pocket', name: 'Pocket GM', blurb: 'Muted colours and handheld-style pixel art.' },
] as const;
export type MenuDesign = typeof MENU_DESIGNS[number]['id'];
const preference = 'cv-menu-design';
const isDesign = (value: unknown): value is MenuDesign => MENU_DESIGNS.some(d => d.id === value);

export function isMenuArtPreview(): boolean {
  return typeof location !== 'undefined' && (new URLSearchParams(location.search).has('menuArt') || document.documentElement.hasAttribute('data-menu-art-preview'));
}

export function readMenuDesign(): MenuDesign {
  const requested = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('menuArt');
  if (isDesign(requested)) return requested;
  try {
    const saved = localStorage.getItem(preference);
    if (isDesign(saved)) return saved;
  } catch { /* The menu also works with storage disabled. */ }
  return 'fieldhouse';
}

export function saveMenuDesign(design: MenuDesign) {
  try { localStorage.setItem(preference, design); } catch { /* Use the selection for this visit. */ }
  if (typeof location === 'undefined') return;
  const url = new URL(location.href);
  if (url.searchParams.has('menuArt') && url.protocol !== 'file:') {
    url.searchParams.set('menuArt', design);
    history.replaceState(history.state, '', url);
  }
}
