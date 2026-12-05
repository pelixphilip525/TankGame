import { useGameStore } from '../../store/gameStore';
import { TrophyIcon } from './icons';

export function Leaderboard() {
  const entries = useGameStore((s) => s.leaderboard).slice(0, 5);

  return (
    <div className="panel leaderboard">
      <div className="panel-title">
        <span className="trophy">
          <TrophyIcon />
        </span>
        Leaderboard
      </div>
      {entries.map((e, i) => (
        <div key={e.id} className={`lb-row${e.isPlayer ? ' player' : ''}`}>
          <span className="lb-rank">{i + 1}</span>
          <span className="lb-name">{e.name}</span>
          <span className="lb-kills">{e.kills}</span>
        </div>
      ))}
    </div>
  );
}
