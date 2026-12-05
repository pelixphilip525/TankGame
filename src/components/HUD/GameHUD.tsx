import { useGameStore } from '../../store/gameStore';
import { PlayerProfile } from './PlayerProfile';
import { MatchScoreboard } from './MatchScoreboard';
import { CurrencyBar } from './CurrencyBar';
import { Leaderboard } from './Leaderboard';
import { ChatPanel } from './ChatPanel';
import { Minimap } from './Minimap';
import { AbilityBar } from './AbilityBar';
import { EquipmentPanel } from './EquipmentPanel';
import { GemShop } from './GemShop';
import { OpticScope } from './OpticScope';
export function GameHUD() {
  const toast = useGameStore((s) => s.toast);
  const opticZoom = useGameStore((s) => s.opticZoom);
  const aimPoint = useGameStore((s) => s.opticSight.aimPoint);
  const onTarget = useGameStore((s) => s.opticSight.onTarget);
  const reload = useGameStore((s) => s.opticSight.reload);
  const reloadMax = useGameStore((s) => s.opticSight.reloadMax);
  const reloading = reload > 0.05;
  const reloadPct = reloading ? Math.max(0, 1 - reload / Math.max(0.01, reloadMax)) : 1;
  const setGemShopOpen = useGameStore((s) => s.setGemShopOpen);
  const requestFire = useGameStore((s) => s.requestFire);
  const matchEnded = useGameStore((s) => s.matchEnded);
  const matchWinner = useGameStore((s) => s.matchWinner);
  const blueScore = useGameStore((s) => s.blueScore);
  const redScore = useGameStore((s) => s.redScore);
  const requestRematch = useGameStore((s) => s.requestRematch);
  const result =
    matchWinner === 'draw' ? 'Draw' : matchWinner === 'blue' ? 'Blue team wins' : 'Red team wins';

  return (
    <div className={`game-hud${opticZoom > 0 ? ' hud-scoped' : ''}`}>
      {opticZoom > 0 && <OpticScope />}
      {opticZoom <= 0 && aimPoint && (
        <div
          className={`aim-marker${onTarget ? ' on-target' : ''}`}
          style={{ left: `${aimPoint.x * 100}%`, top: `${aimPoint.y * 100}%` }}
          aria-hidden
        >
          <span className="ring" />
          <i />
        </div>
      )}
      {opticZoom <= 0 && (
        <div className={`chase-reload${reloading ? ' is-reloading' : ''}`}>
          <span>{reloading ? 'RELOADING...' : 'READY'}</span>
          <div>
            <i style={{ width: `${reloadPct * 100}%` }} />
          </div>
          <b>{reloading ? `${reload.toFixed(1)} s` : ''}</b>
        </div>
      )}
      <div className="hud-top">
        <PlayerProfile />
        <MatchScoreboard />
        <CurrencyBar />
      </div>

      <div className="hud-left">
        <Leaderboard />
        <ChatPanel />
      </div>

      <div className="hud-right">
        <div className="panel minimap">
          <Minimap />
        </div>
        <div className="panel gem-shop-teaser">
          <div className="panel-title">Gem Shop</div>
          <div className="gem-pile" aria-hidden>
            <span />
            <span />
            <span />
          </div>
          <button type="button" className="buy-gems-btn" onClick={() => setGemShopOpen(true)}>
            Buy Gems
          </button>
        </div>
      </div>

      <div className="hud-bottom">
        <span />
        <div className="ability-dock">
          <AbilityBar />
          <div className="mobile-fire-wrap">
            <button type="button" className="mobile-fire-btn" onClick={() => requestFire()}>
              FIRE
            </button>
          </div>
        </div>
        <EquipmentPanel />
      </div>

      {toast && <div className="toast">{toast}</div>}
      {matchEnded && (
        <div className="modal-backdrop match-end">
          <div className="panel match-end-card">
            <div className="boot-kicker">Match complete</div>
            <h2>{result}</h2>
            <p>
              Blue {blueScore} — Red {redScore}
            </p>
            <button type="button" className="upgrade-btn" onClick={() => requestRematch()}>
              Rematch
            </button>
          </div>
        </div>
      )}
      <GemShop />
    </div>
  );
}
