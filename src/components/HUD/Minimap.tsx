import { useEffect, useRef } from 'react';
import { useGameStore } from '../../store/gameStore';
import { PLAY_HALF, terrainHeight } from '../../game/scenes/terrain';

const MAP = PLAY_HALF * 2;
const SIZE = 256;
const SPREAD = 2.15;

type Landmark = { x: number; z: number; kind: 'barrier' | 'gabion' | 'hedgehog' | 'tree' | 'fort' | 'tower' };

function spreadMarks(points: [number, number][], kind: Landmark['kind']): Landmark[] {
  return points.map(([x, z]) => ({ x: x * SPREAD, z: z * SPREAD, kind }));
}

/** Same props / fort layout as BattlefieldScene so the radar matches the field. */
const LANDMARKS: Landmark[] = [
  ...spreadMarks(
    [
      [-12, 8],
      [14, -6],
      [-8, -18],
      [22, 16],
      [-28, 6],
      [8, 28],
      [-34, -20],
      [32, 8],
    ],
    'barrier',
  ),
  { x: -95, z: 25, kind: 'barrier' },
  { x: 110, z: -40, kind: 'barrier' },
  { x: -40, z: 95, kind: 'barrier' },
  { x: 55, z: 80, kind: 'barrier' },
  { x: -140, z: -55, kind: 'barrier' },
  { x: 150, z: 60, kind: 'barrier' },
  { x: 20, z: -110, kind: 'barrier' },
  { x: -160, z: 90, kind: 'barrier' },
  ...spreadMarks(
    [
      [-16, -8],
      [-14, -11],
      [11, 12],
      [26, -18],
      [4, -28],
      [-6, 24],
    ],
    'gabion',
  ),
  ...spreadMarks(
    [
      [-48, 36],
      [52, 28],
      [-46, -48],
      [46, -42],
      [-22, 48],
      [18, -50],
    ],
    'hedgehog',
  ),
  ...spreadMarks(
    [
      [-58, -36],
      [-50, 42],
      [54, -28],
      [46, 52],
      [-62, 18],
      [60, 16],
      [-24, 62],
      [20, -64],
      [-66, -8],
      [64, -46],
      [-8, 70],
      [8, 74],
    ],
    'tree',
  ),
  { x: 0, z: 168, kind: 'fort' },
  { x: -18.5, z: 166, kind: 'tower' },
  { x: 18.5, z: 166, kind: 'tower' },
  { x: -120, z: 90, kind: 'tower' },
];

function paintTerrain(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const step = 2;
  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      const wx = (x / w - 0.5) * MAP;
      const wz = (0.5 - y / h) * MAP;
      const height = terrainHeight(wx, wz);
      if (height < -1.2) ctx.fillStyle = '#6a4f35';
      else if (height < 1.2) ctx.fillStyle = '#c9a46a';
      else if (height < 3.8) ctx.fillStyle = '#d4b57a';
      else if (height < 6.5) ctx.fillStyle = '#c8b48a';
      else ctx.fillStyle = '#e2d6bf';
      ctx.fillRect(x, y, step, step);
    }
  }

  ctx.strokeStyle = 'rgba(255, 236, 200, 0.28)';
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, (PLAY_HALF / MAP) * w * 0.98, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
}

function toPx(x: number, z: number, w: number, h: number) {
  return {
    px: ((x + MAP / 2) / MAP) * w,
    py: ((MAP / 2 - z) / MAP) * h,
  };
}

function paintLandmarks(ctx: CanvasRenderingContext2D, w: number, h: number) {
  for (const mark of LANDMARKS) {
    const { px, py } = toPx(mark.x, mark.z, w, h);
    if (mark.kind === 'fort') {
      ctx.fillStyle = 'rgba(70, 78, 90, 0.92)';
      ctx.strokeStyle = 'rgba(210, 220, 235, 0.55)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(px - 7, py - 5, 14, 10, 2);
      ctx.fill();
      ctx.stroke();
      continue;
    }
    if (mark.kind === 'tower') {
      ctx.fillStyle = '#5b6574';
      ctx.beginPath();
      ctx.arc(px, py, 2.6, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    if (mark.kind === 'tree') {
      ctx.fillStyle = '#3f7a45';
      ctx.beginPath();
      ctx.arc(px, py, 2.2, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    if (mark.kind === 'gabion') {
      ctx.fillStyle = 'rgba(120, 108, 88, 0.95)';
      ctx.fillRect(px - 2, py - 2, 4, 4);
      continue;
    }
    if (mark.kind === 'hedgehog') {
      ctx.strokeStyle = 'rgba(55, 55, 58, 0.9)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(px - 2.5, py - 2.5);
      ctx.lineTo(px + 2.5, py + 2.5);
      ctx.moveTo(px + 2.5, py - 2.5);
      ctx.lineTo(px - 2.5, py + 2.5);
      ctx.stroke();
      continue;
    }
    ctx.fillStyle = 'rgba(88, 92, 98, 0.9)';
    ctx.fillRect(px - 2.5, py - 1.4, 5, 2.8);
  }
}

export function Minimap() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const baseRef = useRef<HTMLCanvasElement | null>(null);
  const tanks = useGameStore((s) => s.minimapTanks);

  useEffect(() => {
    const base = document.createElement('canvas');
    base.width = SIZE;
    base.height = SIZE;
    const bctx = base.getContext('2d');
    if (!bctx) return;
    paintTerrain(bctx, SIZE, SIZE);
    paintLandmarks(bctx, SIZE, SIZE);
    baseRef.current = base;
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!baseRef.current) {
      const base = document.createElement('canvas');
      base.width = SIZE;
      base.height = SIZE;
      const bctx = base.getContext('2d');
      if (!bctx) return;
      paintTerrain(bctx, SIZE, SIZE);
      paintLandmarks(bctx, SIZE, SIZE);
      baseRef.current = base;
    }
    const base = baseRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;

    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(base, 0, 0, w, h);

    ctx.strokeStyle = 'rgba(180, 220, 255, 0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, w - 2, h - 2);

    const drawMarker = (t: (typeof tanks)[number], radius: number) => {
      const { px, py } = toPx(t.x, t.z, w, h);
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(-t.yaw);
      ctx.fillStyle = t.isPlayer ? '#ffffff' : t.team === 'blue' ? '#3ec6ff' : '#ff5a4a';
      ctx.strokeStyle = t.isPlayer ? '#0b2a66' : 'rgba(0,0,0,0.65)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, -radius - 1.5);
      ctx.lineTo(radius * 0.72, radius * 0.95);
      ctx.lineTo(0, radius * 0.28);
      ctx.lineTo(-radius * 0.72, radius * 0.95);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (t.isPlayer) {
        ctx.strokeStyle = 'rgba(255,255,255,0.45)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, -radius - 4);
        ctx.lineTo(0, -radius - 10);
        ctx.stroke();
      }
      ctx.restore();
    };

    for (const tank of tanks) {
      if (tank.isPlayer) continue;
      drawMarker(tank, 5.2);
    }
    const player = tanks.find((tank) => tank.isPlayer);
    if (player) drawMarker(player, 6.6);
  }, [tanks]);

  return <canvas ref={canvasRef} width={SIZE} height={SIZE} aria-label="Battlefield minimap" />;
}
