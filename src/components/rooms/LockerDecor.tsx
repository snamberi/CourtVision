import type { CareerMeta } from '../../career/career';
import { teamColors } from '../../simulation/teamColors';
import { useTeamIdentity } from '../../visuals/TeamIdentityContext';
import { PlayerAvatar } from '../PlayerAvatar';
import { RoomDecorator } from './RoomDecorator';

/** The career player's locker room, with his number in his locker. */
export function LockerDecor({ meta, teamId }: { meta: CareerMeta; teamId?: string | null }) {
  const kit = useTeamIdentity(teamId ?? '') ?? (teamId ? teamColors(teamId) : { primary: '#f47b20', secondary: '#f4f0e6' });
  return <RoomDecorator room="locker" label={`${meta.playerId}'s locker room`} colors={{ team: kit.primary, trim: kit.secondary }} facts={{ jersey: meta.identity.jersey }}
    person={<PlayerAvatar playerId={meta.playerId} teamId={teamId ?? undefined} primaryColor={kit.primary} secondaryColor={kit.secondary} jerseyNumber={meta.identity.jersey} mode="full" size={100} />} />;
}
