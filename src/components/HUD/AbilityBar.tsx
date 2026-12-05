import { useGameStore, type AbilityId } from '../../store/gameStore';
import { BoostIcon, MissileIcon, RepairIcon, ShieldIcon } from './icons';
import type { ReactNode } from 'react';

const ABILITIES: { id: AbilityId; label: string; key: string; icon: ReactNode }[] = [
  { id: 'shield', label: 'Shield', key: '1', icon: <ShieldIcon /> },
  { id: 'boost', label: 'Boost', key: '2', icon: <BoostIcon /> },
  { id: 'missile', label: 'Missile', key: '3', icon: <MissileIcon /> },
  { id: 'repair', label: 'Repair', key: '4', icon: <RepairIcon /> },
];

export function AbilityBar() {
  const abilities = useGameStore((s) => s.abilities);
  const requestAbility = useGameStore((s) => s.requestAbility);
  const setBoostHeld = useGameStore((s) => s.setBoostHeld);

  return (
    <div className="ability-bar">
      {ABILITIES.map((a) => {
        const state = abilities[a.id];
        const onCd = state.cooldown > 0;
        const empty = state.charges <= 0;
        return (
          <button
            key={a.id}
            type="button"
            className={`ability-btn ${a.id}`}
            disabled={onCd || empty}
            onClick={() => requestAbility(a.id)}
            onPointerDown={() => {
              if (a.id === 'boost') setBoostHeld(true);
            }}
            onPointerUp={() => {
              if (a.id === 'boost') setBoostHeld(false);
            }}
            onPointerLeave={() => {
              if (a.id === 'boost') setBoostHeld(false);
            }}
          >
            <span className="charges">{state.charges}</span>
            <span className="ability-key">{a.key}</span>
            <span className="ability-icon">{a.icon}</span>
            <span>{a.label}</span>
            {onCd && <span className="cd">{Math.ceil(state.cooldown)}</span>}
          </button>
        );
      })}
    </div>
  );
}
