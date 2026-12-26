import { cloudEnabled, useAccount } from '../cloud/account';
import { localName, levelFor } from '../profile/profile';
import { gemBalance, type RelicState } from '../relics/relics';
import { AccountButton } from './cloud/AccountButton';
import { DevShortcut } from './cloud/DevShortcut';
import { useOwnDeveloperTitle } from './cloud/DeveloperRewards';
import { NotificationApp } from './cloud/NotificationCentre';
import { FriendsApp } from './cloud/friends/FriendsApp';
import { MyAvatar } from './UserAvatar';
import { PixelIcon } from './PixelIcon';
import { menuArt } from '../menu/art';
import type { MenuDesign } from '../menu/design';
import { downloadsWindows, startInstall, useInstallState } from '../pwa/pwa';

interface Props {
  design?: MenuDesign;
  xp: number;
  wallet: RelicState;
  onProfile: () => void;
  onBoards: () => void;
  onShop: () => void;
  onSettings: () => void;
  onFriends: () => void;
  onFriendList: () => void;
}

export function MenuMasthead({ design, xp, wallet, onProfile, onBoards, onShop, onSettings, onFriends, onFriendList }: Props) {
  const account = useAccount();
  const developerTitle = useOwnDeveloperTitle(account.userId);
  const level = levelFor(xp);
  const name = account.profile?.username || localName();
  const install = useInstallState();
  const installLabel = downloadsWindows(install) ? 'Download CourtVision' : 'Install CourtVision';
  return <header className="arena-header">
    <a className="arena-brand" href="#/menu" aria-label="CourtVision home"><img src={menuArt('hoop', design)} alt="" /><span>CourtVision</span></a>
    <div className="arena-header-tools">
      <div className="arena-wallet">{([['coin', 'coins', wallet.coins], ['gem', 'gems', gemBalance(wallet)]] as const).map(([art, label, value]) =>
        <button key={art} type="button" onClick={onShop} aria-label={`${value.toLocaleString()} ${label}, open shop`}>
          <img src={menuArt(art, design)} alt="" /><b>{value.toLocaleString()}</b></button>)}</div>
      <AccountButton onCommunity={onBoards} onProfile={onProfile} boards={false} signedInChip={false} />
      <span className="arena-header-icons">
        <DevShortcut />
        {install !== 'installed' && <button className="arena-install" type="button" aria-label={installLabel} title={installLabel} onClick={() => void startInstall('menu')}><PixelIcon name="down" size={18} /></button>}
        {cloudEnabled && <FriendsApp onOpen={onFriends} />}
        <NotificationApp onFriends={onFriends} onFriendList={onFriendList} />
        <button type="button" aria-label="Settings" title="Settings" onClick={onSettings}><PixelIcon name="gear" size={19} /></button>
      </span>
      <button type="button" className="arena-account" onClick={onProfile} aria-label={`Profile for ${name}, level ${level.level}`} title={`${xp.toLocaleString()} XP`}>
        <span className="arena-portrait"><MyAvatar mode="portrait" size={29} animate={false} title="" /></span>
        <span className="arena-player"><b>{name}</b>{developerTitle && <small className="menu-developer-title" title={developerTitle}>{developerTitle}</small>}<small>Level {level.level}</small></span>
      </button>
    </div>
  </header>;
}
