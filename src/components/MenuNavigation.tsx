import { MENU_SECTIONS, type MenuSection } from '../menu/sections';
import { PixelIcon } from './PixelIcon';

export function MenuNavigation({ section, onSection }: { section?: MenuSection; onSection: (section: MenuSection) => void }) {
  return <nav className="arena-nav" aria-label="Main menu">
    <div className="arena-nav-inner">
      {MENU_SECTIONS.map(item =>
        <button key={item.id} type="button" aria-current={item.id === section ? 'page' : undefined} onClick={() => onSection(item.id)}>
          <PixelIcon name={item.icon} size={18} /><span>{item.title}</span>
        </button>)}
    </div>
  </nav>;
}
