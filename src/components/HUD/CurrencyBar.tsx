import { useGameStore } from '../../store/gameStore';
import { WalletIcon } from './icons';

export function CurrencyBar() {
  const gems = useGameStore((s) => s.gems);
  const walletConnected = useGameStore((s) => s.walletConnected);
  const walletAddress = useGameStore((s) => s.walletAddress);
  const setGemShopOpen = useGameStore((s) => s.setGemShopOpen);
  const connectWallet = useGameStore((s) => s.connectWallet);
  const disconnectWallet = useGameStore((s) => s.disconnectWallet);

  return (
    <div className="currency-bar">
      <div className="gems-chip">
        <span className="gem-icon" />
        <span>{gems}</span>
        <button className="icon-btn" type="button" onClick={() => setGemShopOpen(true)} aria-label="Buy gems">
          +
        </button>
      </div>
      {walletConnected ? (
        <button className="wallet-btn" type="button" onClick={disconnectWallet} title="Disconnect">
          <WalletIcon />
          {walletAddress}
        </button>
      ) : (
        <button className="wallet-btn" type="button" onClick={connectWallet}>
          <WalletIcon />
          Connect Wallet
        </button>
      )}
    </div>
  );
}
