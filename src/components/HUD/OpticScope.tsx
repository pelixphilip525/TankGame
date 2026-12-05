import { useGameStore } from '../../store/gameStore';

const ZOOMS = [24, 16, 12, 8, 4, 2];

function compassLabel(deg: number) {
  const d = ((deg % 360) + 360) % 360;
  const names: Record<number, string> = {
    0: 'N',
    45: 'NE',
    90: 'E',
    135: 'SE',
    180: 'S',
    225: 'SW',
    270: 'W',
    315: 'NW',
  };
  return names[d] ?? String(d);
}

function compassTicks(heading: number) {
  const start = Math.round((heading - 100) / 15) * 15;
  const ticks = [];
  for (let deg = start; deg <= heading + 100; deg += 15) {
    const offset = deg - heading;
    if (Math.abs(offset) > 96) continue;
    const norm = ((Math.round(deg) % 360) + 360) % 360;
    const labeled = norm % 30 === 0 || norm % 45 === 0;
    ticks.push({
      deg,
      label: labeled ? compassLabel(Math.round(deg)) : '',
      arc: (offset / 96) * 74,
    });
  }
  return ticks;
}

export function OpticScope() {
  const sight = useGameStore((s) => s.opticSight);
  const opticZoom = useGameStore((s) => s.opticZoom);

  const nearest = ZOOMS.reduce((best, step) =>
    Math.abs(step - opticZoom) < Math.abs(best - opticZoom) ? step : best,
  );
  const heading = ((Math.round(sight.heading) % 360) + 360) % 360;
  const reloading = sight.reload > 0.05;
  const reloadPct = reloading ? Math.max(0, 1 - sight.reload / Math.max(0.01, sight.reloadMax)) : 1;
  const target = sight.target;
  const targetInLens = !!target && (target.x - 0.5) ** 2 + (target.y - 0.5) ** 2 < 0.12;

  return (
    <div className="scope">
      <div className="scope-lens" />

      <div className="scope-zoom">
        {ZOOMS.map((step) => (
          <div key={step} className={`scope-zoom-step${step === nearest ? ' is-active' : ''}`}>
            {step === nearest && <span className="scope-zoom-arrow" />}
            {step === nearest ? opticZoom.toFixed(1) : step.toFixed(1)}×
          </div>
        ))}
      </div>

      <div className="scope-compass">
        {compassTicks(sight.heading).map((tick) => (
          <span
            key={tick.deg}
            className={tick.label ? 'is-major' : ''}
            style={{ ['--arc' as string]: `${tick.arc}deg` }}
          >
            {tick.label}
          </span>
        ))}
        <div className="scope-heading">{String(heading).padStart(3, '0')}°</div>
      </div>

      <div className="scope-range">
        <span>RANGE</span>
        <strong>{Math.max(0, Math.round(sight.range)).toLocaleString('en-US')} m</strong>
      </div>

      <div className={`scope-cross${sight.onTarget ? ' on-target' : ''}`} aria-hidden>
        <span className="arm-h" />
        <span className="arm-v" />
        <i />
      </div>

      {targetInLens && target && (
        <div className="scope-lock" style={{ left: `${target.x * 100}%`, top: `${target.y * 100}%` }}>
          <div className="scope-bracket"><i /><i /><i /><i /></div>
          <div className="scope-lock-tag">
            <b><span /> ENEMY {target.name.toUpperCase()}</b>
            <small>{Math.round(target.range).toLocaleString('en-US')} m</small>
          </div>
        </div>
      )}

      <div className="scope-reload">
        <span>{reloading ? 'RELOADING...' : 'READY'}</span>
        <div><i style={{ width: `${reloadPct * 100}%` }} /></div>
        <b>{reloading ? `${sight.reload.toFixed(1)} s` : ''}</b>
      </div>

    </div>
  );
}
