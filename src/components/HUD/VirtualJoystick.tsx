import { useEffect, useRef, type PointerEvent } from 'react';
import { useGameStore } from '../../store/gameStore';

export function VirtualJoystick() {
  const setJoystick = useGameStore((s) => s.setJoystick);
  const joy = useGameStore((s) => s.joystick);
  const active = useRef(false);
  const origin = useRef({ x: 0, y: 0 });

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    active.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    origin.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    update(e.clientX, e.clientY);
  };

  const update = (x: number, y: number) => {
    const dx = x - origin.current.x;
    const dy = y - origin.current.y;
    const max = 40;
    const len = Math.hypot(dx, dy) || 1;
    const clamped = Math.min(len, max);
    const nx = (dx / len) * clamped;
    const ny = (dy / len) * clamped;
    // y inverted: up = forward
    setJoystick(nx / max, -ny / max);
  };

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!active.current) return;
    update(e.clientX, e.clientY);
  };

  const onUp = () => {
    active.current = false;
    setJoystick(0, 0);
  };

  useEffect(() => {
    const reset = () => {
      active.current = false;
      setJoystick(0, 0);
    };
    window.addEventListener('blur', reset);
    return () => window.removeEventListener('blur', reset);
  }, [setJoystick]);

  return (
    <div
      className="joystick"
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
    >
      <span className={`pad-arrow up${joy.y > 0.35 ? ' on' : ''}`} />
      <span className={`pad-arrow down${joy.y < -0.35 ? ' on' : ''}`} />
      <span className={`pad-arrow left${joy.x < -0.35 ? ' on' : ''}`} />
      <span className={`pad-arrow right${joy.x > 0.35 ? ' on' : ''}`} />
      <div
        className="joystick-knob"
        style={{
          transform: `translate(calc(-50% + ${joy.x * 28}px), calc(-50% + ${-joy.y * 28}px))`,
        }}
      />
    </div>
  );
}
