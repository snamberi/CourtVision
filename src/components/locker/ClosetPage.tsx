import { MenuHeading } from '../menu/MenuScreen';
import { SectionLinks } from '../menu/SectionLinks';
import '../extrasRooms.css';
import { useState } from 'react';
import { AvatarEditor } from '../AvatarEditor';
import { ClosetPickers, CLOSET_TABS, type ClosetTab } from '../ProfilePanel';
import { MyRatingsPanel, PetsPanel } from './PlayerAndPets';
import '../hunt/hunt.css';
import './locker.css';

/**
 * The Closet (a phone app): everything you wear, in one place. Your character and its pieces, its ratings, your pet,
 * your picture frame, profile icon, name and title colours, titles, share-card frame, court floor, menu phone and the
 * app look.
 * Your Profile shows the result; this is where you change it.
 */
export function ClosetPage({ onExit, onProfile, initialTab = 'character' }: { onExit: () => void; onProfile?: () => void; initialTab?: ClosetTab }) {
  const [tab, setTab] = useState<ClosetTab>(initialTab);
  return <div className="hunt extras-room locker closet-page">
    <MenuHeading art="lockers" line="Dress your player." title="Closet" onBack={onExit}
      actions={onProfile && <button type="button" className="arena-secondary" onClick={onProfile}>Profile</button>} />
    <SectionLinks label="Closet sections" options={CLOSET_TABS} current={tab} onSelect={setTab} />
    {tab === 'character' ? <AvatarEditor /> : tab === 'ratings' ? <MyRatingsPanel /> : tab === 'pets' ? <PetsPanel /> : <ClosetPickers tab={tab} />}
  </div>;
}
