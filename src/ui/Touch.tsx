import { useEffect, useRef, useState } from 'react';
import { input } from '../game/input';
import type { UIState } from '../game/Game';

function Btn({ label, x, y, size, hold, tap, className = '', top, left }: { label: string; x: string; y: string; size: number; hold?: string; tap?: string; className?: string; top?: string; left?: string }) {
  const [on, setOn] = useState(false);
  return (
    <div
      className={`tbtn ${on ? 'on' : ''} ${className}`}
      style={top ? { left, top, width: size, height: size } : { right: x, bottom: y, width: size, height: size }}
      onPointerDown={(e) => {
        e.preventDefault();
        (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
        setOn(true);
        if (hold) input.hold(hold, true);
        if (tap) input.tap(tap);
      }}
      onPointerUp={() => {
        setOn(false);
        if (hold) input.hold(hold, false);
      }}
      onPointerCancel={() => {
        setOn(false);
        if (hold) input.hold(hold, false);
      }}
    >
      {label}
    </div>
  );
}

export default function Touch({ ui }: { ui: UIState }) {
  const stick = useRef<HTMLDivElement>(null);
  const knob = useRef<HTMLDivElement>(null);
  const look = useRef<{ id: number; x: number; y: number } | null>(null);
  const sid = useRef<number | null>(null);

  useEffect(() => () => input.reset(), []);

  const moveStick = (e: React.PointerEvent) => {
    const el = stick.current!;
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2,
      cy = r.top + r.height / 2;
    let dx = (e.clientX - cx) / (r.width / 2),
      dy = (e.clientY - cy) / (r.height / 2);
    const l = Math.hypot(dx, dy);
    if (l > 1) {
      dx /= l;
      dy /= l;
    }
    input.moveX = Math.abs(dx) < 0.1 ? 0 : dx;
    input.moveY = Math.abs(dy) < 0.1 ? 0 : -dy;
    if (knob.current) knob.current.style.transform = `translate(${dx * 38}px, ${dy * 38}px)`;
  };
  const endStick = () => {
    sid.current = null;
    input.moveX = input.moveY = 0;
    if (knob.current) knob.current.style.transform = 'translate(0,0)';
  };

  const v = ui.veh;
  const air = v && v.air;
  const inCar = v && !v.air;
  return (
    <div className="ui-layer" style={{ zIndex: 20 }}>
      {/* look area */}
      <div
        className="absolute pe"
        style={{ right: 0, top: 0, width: '55%', height: '100%', touchAction: 'none' }}
        onPointerDown={(e) => {
          if (look.current) return;
          look.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
          (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
          if (ui.letterbox) input.tap('NextBtn');
        }}
        onPointerMove={(e) => {
          const l = look.current;
          if (!l || l.id !== e.pointerId) return;
          input.lookDX += e.clientX - l.x;
          input.lookDY += e.clientY - l.y;
          l.x = e.clientX;
          l.y = e.clientY;
        }}
        onPointerUp={() => (look.current = null)}
        onPointerCancel={() => (look.current = null)}
      />
      {/* stick */}
      <div
        ref={stick}
        className="absolute pe"
        style={{ left: 26, bottom: 30, width: 132, height: 132, borderRadius: '50%', background: 'rgba(20,20,50,0.35)', border: '2px solid rgba(255,255,255,0.35)', touchAction: 'none' }}
        onPointerDown={(e) => {
          e.preventDefault();
          sid.current = e.pointerId;
          (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
          moveStick(e);
        }}
        onPointerMove={(e) => {
          if (sid.current === e.pointerId) moveStick(e);
        }}
        onPointerUp={endStick}
        onPointerCancel={endStick}
      >
        <div ref={knob} style={{ position: 'absolute', left: 41, top: 41, width: 50, height: 50, borderRadius: '50%', background: 'rgba(255,45,149,0.65)', border: '2px solid #fff', pointerEvents: 'none' }} />
      </div>
      {/* action buttons */}
      {!ui.letterbox && (
        <>
          {!v && (
            <>
              <Btn label="FIRE" x="22px" y="42px" size={86} hold="FireBtn" />
              <Btn label="AIM" x="120px" y="30px" size={58} hold="AimBtn" />
              <Btn label="JUMP" x="22px" y="140px" size={54} tap="JumpBtn" />
              <Btn label="RUN" x="86px" y="104px" size={50} hold="SprintBtn" />
              <Btn label="GUN" x="156px" y="102px" size={48} tap="WeaponBtn" />
              <Btn label="RLD" x="214px" y="30px" size={44} tap="ReloadBtn" />
            </>
          )}
          {inCar && (
            <>
              <Btn label="BRAKE" x="22px" y="42px" size={86} hold="BrakeBtn" />
              <Btn label="HORN" x="120px" y="30px" size={54} tap="HornBtn" />
              <Btn label="FIRE" x="22px" y="140px" size={54} hold="FireBtn" />
              <Btn label="GUN" x="86px" y="104px" size={46} tap="WeaponBtn" />
            </>
          )}
          {air && (
            <>
              <Btn label="▲" x="22px" y="120px" size={70} hold="UpBtn" />
              <Btn label="▼" x="22px" y="36px" size={70} hold="DownBtn" />
              <Btn label="FIRE" x="110px" y="60px" size={64} hold="FireBtn" />
            </>
          )}
          <Btn label={v ? 'EXIT' : 'ENTER'} x="26px" y="236px" size={56} tap="EnterBtn" className="!border-cyan-300" />
          <Btn label="MAP" x="0" y="0" left="calc(50% - 52px)" top="10px" size={42} tap="MapBtn" />
          <Btn label="II" x="0" y="0" left="calc(50% + 6px)" top="10px" size={42} tap="PauseBtn" />
        </>
      )}
    </div>
  );
}
