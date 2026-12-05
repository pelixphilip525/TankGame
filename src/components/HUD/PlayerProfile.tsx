import { useGameStore } from '../../store/gameStore';
import { SoldierAvatarIcon } from './icons';

export function PlayerProfile() {
  const username = useGameStore((s) => s.username);
  const level = useGameStore((s) => s.level);
  const xp = useGameStore((s) => s.xp);
  const xpToNext = useGameStore((s) => s.xpToNext);
  const health = useGameStore((s) => s.playerHealth);
  const maxHealth = useGameStore((s) => s.playerMaxHealth);
  const pct = Math.min(100, (xp / xpToNext) * 100);
  const hpPct = Math.min(100, (health / Math.max(1, maxHealth)) * 100);

  return (
    <div className="panel player-profile">
      <div className="player-profile-main">
        <div className="avatar" aria-hidden>
          <div className="avatar-face">
            <SoldierAvatarIcon />
          </div>
        </div>
        <div className="profile-meta">
          <div className="profile-name">{username}</div>
          <div className="profile-row">
            <span className="level-badge">
              <span className="star">★</span>
              Level {level}
            </span>
            <div className="xp-wrap">
              <div className="xp-bar">
                <div className="xp-fill" style={{ width: `${pct}%` }} />
              </div>
              <div className="xp-label">
                {xp.toLocaleString()} / {xpToNext.toLocaleString()} XP
              </div>
            </div>
          </div>
        </div>
      </div>
      <div className="hp-wrap" aria-label="Tank health">
        <span className="hp-tag">HP</span>
        <div className="hp-bar">
          <div className="hp-fill" style={{ width: `${hpPct}%` }} />
        </div>
        <div className="hp-label">
          {Math.round(health)} / {Math.round(maxHealth)}
        </div>
      </div>
    </div>
  );
}
