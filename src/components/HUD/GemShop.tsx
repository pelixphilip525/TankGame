import { useGameStore } from '../../store/gameStore';

const PACKAGES = [
  { gems: 500, price: '$4.99' },
  { gems: 1200, price: '$9.99' },
  { gems: 2500, price: '$19.99' },
  { gems: 6000, price: '$39.99' },
];

export function GemShop() {
  const open = useGameStore((s) => s.gemShopOpen);
  const setGemShopOpen = useGameStore((s) => s.setGemShopOpen);
  const buyGemPackage = useGameStore((s) => s.buyGemPackage);

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={() => setGemShopOpen(false)}>
      <div className="panel gem-shop-modal" onClick={(e) => e.stopPropagation()}>
        <h2>Gem Shop</h2>
        <p>Demo Mode — packages credit gems locally. No real payment is processed.</p>
        <div className="gem-packages">
          {PACKAGES.map((p) => (
            <button
              key={p.gems}
              type="button"
              className="gem-package"
              onClick={() => buyGemPackage(p.gems)}
            >
              <span>
                <span className="gem-icon" style={{ display: 'inline-block', verticalAlign: 'middle', marginRight: 8 }} />
                {p.gems.toLocaleString()} Gems
              </span>
              <span className="price">{p.price}</span>
            </button>
          ))}
        </div>
        <button type="button" className="close-shop" onClick={() => setGemShopOpen(false)}>
          Close
        </button>
      </div>
    </div>
  );
}
