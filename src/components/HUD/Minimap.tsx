import { useEffect, useRef } from 'react';
import { useGameStore } from '../../store/gameStore';
import { PLAY_HALF, terrainHeight } from '../../game/scenes/terrain';

const MAP = PLAY_HALF * 2;

export function Minimap() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tanks = useGameStore((s) => s.minimapTanks);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;

    const step = 4;
    for (let y = 0; y < h; y += step) {
      for (let x = 0; x < w; x += step) {
        const wx = (x / w - 0.5) * MAP;
        const wz = (0.5 - y / h) * MAP;
        const height = terrainHeight(wx, wz);
        if (height < -1.5) ctx.fillStyle = '#5c4632';
        else if (height > 7) ctx.fillStyle = '#d9d0c0';
        else if (height > 3.5) ctx.fillStyle = '#c49a62';
        else ctx.fillStyle = '#b88858';
        ctx.fillRect(x, y, step, step);
      }
    }

    ctx.strokeStyle = 'rgba(255,255,255,0.2)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, w - 2, h - 2);

    const toPx = (x: number, z: number) => ({
      px: ((x + MAP / 2) / MAP) * w,
      py: ((MAP / 2 - z) / MAP) * h,
    });

    const drawMarker = (t: (typeof tanks)[number], radius: number) => {
      const { px, py } = toPx(t.x, t.z);
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(-t.yaw);
      ctx.fillStyle = t.isPlayer ? '#ffffff' : t.team === 'blue' ? '#3ec6ff' : '#ff5a4a';
      ctx.strokeStyle = t.isPlayer ? '#143a7a' : 'rgba(0,0,0,0.7)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      if (t.isPlayer || t.team === 'blue') {
        ctx.moveTo(0, -radius - 2);
        ctx.lineTo(radius * 0.75, radius);
        ctx.lineTo(0, radius * 0.35);
        ctx.lineTo(-radius * 0.75, radius);
      } else {
        ctx.moveTo(0, -radius);
        ctx.lineTo(radius, 0);
        ctx.lineTo(0, radius);
        ctx.lineTo(-radius, 0);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    };

    for (const tank of tanks) {
      if (tank.isPlayer) continue;
      drawMarker(tank, tank.team === 'blue' ? 5 : 5.5);
    }
    const player = tanks.find((tank) => tank.isPlayer);
    if (player) drawMarker(player, 7);
  }, [tanks]);

  return <canvas ref={canvasRef} width={220} height={220} />;
}
