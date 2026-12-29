import type { League } from '../../simulation/league';
import { teamColors } from '../../simulation/teamColors';
import { useTeamIdentity } from '../../visuals/TeamIdentityContext';
import { MyAvatar } from '../UserAvatar';
import { RoomDecorator } from './RoomDecorator';

/** Your Franchise office: your own character, the team's colours, titles and retired numbers. */
export function OfficeDecor({ league, teamId }: { league: League; teamId: string }) {
  const kit = useTeamIdentity(teamId) ?? teamColors(teamId), team = league.teams.find(t => t.teamId === teamId);
  const titles = (league.franchiseHistory ?? []).filter(r => r.teamSeasons?.some(t => t.teamId === teamId && t.playoffFinish === 'Champion')).length;
  return <RoomDecorator room="office" label="Your office" colors={{ team: kit.primary, trim: kit.secondary }} facts={{ titles, numbers: (team?.retiredJerseys ?? []).map(j => j.number) }} person={<MyAvatar size={100} />} />;
}
