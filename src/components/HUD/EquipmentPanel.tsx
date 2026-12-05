import { useGameStore } from '../../store/gameStore';

export function EquipmentPanel() {
  const level = useGameStore((s) => s.firepowerLevel);
  const cost = useGameStore((s) => s.upgradeCost);
  const gems = useGameStore((s) => s.gems);
  const upgradeFirepower = useGameStore((s) => s.upgradeFirepower);
  const setGemShopOpen = useGameStore((s) => s.setGemShopOpen);

  return (
    <div className="panel equipment-panel">
      <div className="equip-header">Tank Upgrade</div>
      <div className="equip-title">Firepower Lv. {level}</div>
      <div className="equip-bar">
        <div className="equip-fill" style={{ width: `${Math.min(100, 20 + level * 16)}%` }} />
      </div>
      <div className="equip-actions">
        <button className="cost-pill" type="button" onClick={() => setGemShopOpen(true)}>
          <span className="gem-icon" style={{ width: 14, height: 14 }} />
          {cost}
        </button>
        <button
          className="upgrade-btn"
          type="button"
          disabled={gems < cost || level >= 10}
          onClick={() => upgradeFirepower()}
        >
          ▲ Upgrade
        </button>
      </div>
    </div>
  );
}
