import { useGameStore } from '../../store/gameStore';
import { TankIcon } from './icons';

function formatTime(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function MatchScoreboard() {
  const blue = useGameStore((s) => s.blueScore);
  const red = useGameStore((s) => s.redScore);
  const time = useGameStore((s) => s.matchTimeLeft);

  return (
    <div className="match-scoreboard">
      <div className="team-score blue">
        <span className="team-icon blue">
          <TankIcon />
        </span>
        {blue}
      </div>
      <div className="match-timer">{formatTime(time)}</div>
      <div className="team-score red">
        {red}
        <span className="team-icon red">
          <TankIcon />
        </span>
      </div>
    </div>
  );
}
