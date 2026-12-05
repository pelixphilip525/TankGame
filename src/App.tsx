import { useEffect, useRef, useState } from 'react';
import { GameEngine } from './game/engine/GameEngine';
import { useGameStore } from './store/gameStore';
import { GameHUD } from './components/HUD/GameHUD';
import './styles/hud.css';

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');
  const rematchNonce = useGameStore((s) => s.rematchNonce);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setStatus('loading');

    engineRef.current?.dispose();
    const engine = new GameEngine(canvas, {
      onReady: () => setStatus('ready'),
      onError: (err) => {
        setStatus('error');
        setError(err instanceof Error ? err.message : 'The battlefield failed to load.');
      },
    });
    engineRef.current = engine;
    engine.start();

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [rematchNonce]);

  return (
    <div className="game-shell">
      <canvas ref={canvasRef} className="game-canvas" tabIndex={0} />
      <GameHUD />
      {status !== 'ready' && (
        <div className="boot-screen">
          <div className="boot-card">
            <div className="boot-kicker">Armored division</div>
            <h1>Tank Battle Arena</h1>
            {status === 'error' ? <p className="boot-error">{error}</p> : <p>Deploying armor and lighting the field…</p>}
            {status === 'loading' && <div className="boot-bar" />}
          </div>
        </div>
      )}
    </div>
  );
}
