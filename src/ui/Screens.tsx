import { useEffect, useRef, useState } from 'react';
import type { Game, UIState, DeviceMode } from '../game/Game';
import { getScores, fmtMoney } from '../game/util';
import { MISSIONS } from '../game/missions';
import { STORIES, PROPERTIES } from '../game/poi';
import { sound } from '../game/audio';

export function Settings({ game, ui, onClose }: { game: Game; ui: UIState; onClose: () => void }) {
  const [music, setMusic] = useState(sound.musicOn);
  const [mute, setMute] = useState(sound.muted);
  const modes: { id: DeviceMode; label: string; desc: string }[] = [
    { id: 'auto', label: '自动检测', desc: `当前识别为：${ui.detectedMobile ? '手机 / 触控设备' : '电脑 / 键鼠设备'}` },
    { id: 'mobile', label: '手机', desc: '显示虚拟摇杆、滑动视角与操作按钮' },
    { id: 'desktop', label: '电脑', desc: '使用 WASD + 鼠标（隐藏触控按钮）' },
  ];
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 pe fade-in" data-ui onClick={onClose}>
      <div className="panel p-6 w-[min(520px,94vw)] max-h-[90vh] overflow-auto" data-scroll onClick={(e) => e.stopPropagation()}>
        <div className="display text-3xl text-center text-[#38e8ff] neon-text mb-4">设置 / SETTINGS</div>

        <div className="mb-5">
          <div className="text-xs uppercase tracking-widest text-[#ffd23d] font-bold mb-2">1. 设备与操作模式（手机 / 电脑）</div>
          <div className="grid grid-cols-3 gap-2">
            {modes.map((m) => {
              const active = ui.deviceMode === m.id;
              return (
                <button
                  key={m.id}
                  className={`btn !min-w-0 !px-2 !py-2.5 !text-sm ${active ? 'gold' : 'alt'}`}
                  onClick={() => {
                    sound.init();
                    sound.ui();
                    game.setDeviceMode(m.id);
                  }}
                >
                  {m.label}
                </button>
              );
            })}
          </div>
          <div className="text-xs opacity-80 mt-2 text-center">
            {modes.find((m) => m.id === ui.deviceMode)?.desc}
            {' · '}
            当前生效：<b className="text-[#38e8ff]">{ui.touch ? '手机摇杆 + 按钮' : '电脑键鼠'}</b>
          </div>
        </div>

        <div className="border-t border-white/10 pt-4 mb-4">
          <div className="text-xs uppercase tracking-widest opacity-70 font-bold mb-2">2. 声音设置</div>
          <div className="flex gap-2 justify-center">
            <button
              className={`btn !min-w-0 !px-5 !text-sm ${music ? 'gold' : 'alt'}`}
              onClick={() => {
                sound.init();
                sound.musicOn = !sound.musicOn;
                setMusic(sound.musicOn);
              }}
            >
              音乐：{music ? '开' : '关'}
            </button>
            <button
              className={`btn !min-w-0 !px-5 !text-sm ${!mute ? 'gold' : 'alt'}`}
              onClick={() => {
                sound.init();
                sound.setMuted(!sound.muted);
                setMute(sound.muted);
              }}
            >
              音效：{mute ? '关' : '开'}
            </button>
          </div>
        </div>

        <div className="text-center mt-4">
          <button className="btn alt" onClick={onClose}>
            完成
          </button>
        </div>
      </div>
    </div>
  );
}

export function Scores({ onClose }: { onClose: () => void }) {
  const rows = getScores();
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 pe fade-in" data-ui onClick={onClose}>
      <div className="panel p-6 w-[min(640px,94vw)]" onClick={(e) => e.stopPropagation()}>
        <div className="display text-3xl text-center text-[#ffd23d] neon-text mb-3">HIGH SCORES</div>
        {rows.length === 0 ? (
          <div className="text-center opacity-70 py-8">No scores yet. Cause some chaos and come back.</div>
        ) : (
          <table className="w-full text-left text-[15px]">
            <thead className="text-xs uppercase tracking-widest opacity-60">
              <tr>
                <th className="py-1">#</th>
                <th>Name</th>
                <th className="text-right">Score</th>
                <th className="text-right hidden sm:table-cell">Missions</th>
                <th className="text-right hidden sm:table-cell">Kills</th>
                <th className="text-right hidden sm:table-cell">Date</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.id} className="border-t border-white/10" style={{ color: i === 0 ? '#ffd23d' : i < 3 ? '#8ff0ff' : '#fff' }}>
                  <td className="py-1.5 display">{i + 1}</td>
                  <td className="font-bold">{r.name}</td>
                  <td className="text-right display">{r.score.toLocaleString()}</td>
                  <td className="text-right hidden sm:table-cell">{r.missions}</td>
                  <td className="text-right hidden sm:table-cell">{r.kills}</td>
                  <td className="text-right hidden sm:table-cell opacity-70">{r.date}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <div className="text-center mt-4">
          <button className="btn alt" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

export function Controls({ onClose }: { onClose: () => void }) {
  const rows: [string, string][] = [
    ['W A S D', 'Move / drive'],
    ['Mouse', 'Look · Left click fire · Right click aim (auto lock-on)'],
    ['Scroll wheel', 'Weapon wheel (or keys 1-8)'],
    ['Shift', 'Sprint · aircraft: throttle up / climb'],
    ['Space', 'Jump · handbrake in cars'],
    ['F / Enter', 'Enter, exit, hijack vehicles'],
    ['R', 'Reload'],
    ['M', 'Full-screen map (click to set GPS waypoint)'],
    ['H · C', 'Horn · look behind'],
    ['Q / E · Ctrl', 'Aircraft: rudder/strafe · throttle down / descend'],
    ['Esc / P', 'Pause'],
  ];
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 pe fade-in" data-ui onClick={onClose}>
      <div className="panel p-6 w-[min(640px,94vw)] max-h-[90vh] overflow-auto" data-scroll onClick={(e) => e.stopPropagation()}>
        <div className="display text-3xl text-center text-[#38e8ff] neon-text mb-3">CONTROLS</div>
        {rows.map(([k, v]) => (
          <div key={k} className="flex gap-3 py-1 border-t border-white/10 text-[15px]">
            <div className="w-36 shrink-0 font-bold text-[#ffd23d]">{k}</div>
            <div>{v}</div>
          </div>
        ))}
        <div className="mt-3 text-sm opacity-80">Touch: left stick moves/steers, drag the right side to look, buttons for fire / aim / jump / enter. Walk into coloured letter markers to start story missions.</div>
        <div className="text-center mt-4">
          <button className="btn alt" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

export function Title({ game, ui }: { game: Game; ui: UIState }) {
  const [step, setStep] = useState<'main' | 'char'>('main');
  const [modal, setModal] = useState<'settings' | 'scores' | 'controls' | null>(null);
  if (ui.mode !== 'title') return null;
  return (
    <div className="fixed inset-0 z-30 flex flex-col items-center justify-center text-center pe" data-ui style={{ background: 'radial-gradient(ellipse at center, rgba(5,5,20,0.1) 20%, rgba(5,2,20,0.78) 100%)' }}>
      <div className="absolute inset-0 scan opacity-30 pointer-events-none" />
      <div className="title-logo" style={{ fontSize: 'min(13vw, 120px)', lineHeight: 0.95 }}>
        NEON
        <br />
        MIRAGE
      </div>
      <div className="mt-3 text-sm md:text-lg tracking-[0.35em] uppercase text-cyan-200 neon-text">Open-world crime sandbox · Mirage City</div>
      {step === 'main' ? (
        <div className="mt-8 flex flex-col gap-3 items-center fade-in">
          <button className="btn gold" onClick={() => { sound.init(); sound.ui(); setStep('char'); }}>
            New game
          </button>
          {ui.hasSave && (
            <button className="btn" onClick={() => game.start(false, true)}>
              Continue
            </button>
          )}
          <button className="btn alt" onClick={() => { sound.init(); sound.ui(); setModal('settings'); }}>
            设置 Settings ({ui.touch ? '手机' : '电脑'})
          </button>
          <button className="btn alt" onClick={() => { sound.init(); setModal('scores'); }}>
            High scores
          </button>
          <button className="btn alt" onClick={() => { sound.init(); setModal('controls'); }}>
            Controls
          </button>
        </div>
      ) : (
        <div className="mt-6 fade-in">
          <div className="display text-xl mb-3 text-[#ffd23d]">CHOOSE YOUR PROTAGONIST</div>
          <div className="flex gap-4 flex-wrap justify-center px-4">
            {[
              { f: false, name: 'Marco Vale', tag: 'Ex-courier. Quick hands, quicker mouth.', c: '#38e8ff', icon: '🕴️' },
              { f: true, name: 'Marina Vale', tag: 'Ex-bookie. Cold math, hot temper.', c: '#ff2d95', icon: '💃' },
            ].map((p) => (
              <button key={p.name} className="panel p-5 w-64 pe hover:scale-105 transition-transform" style={{ borderColor: p.c, boxShadow: `0 0 24px ${p.c}66` }} onClick={() => game.start(p.f, false)}>
                <div style={{ fontSize: 64 }}>{p.icon}</div>
                <div className="display text-xl" style={{ color: p.c }}>
                  {p.name}
                </div>
                <div className="text-sm opacity-80 mt-1">{p.tag}</div>
              </button>
            ))}
          </div>
          <button className="btn alt mt-5" onClick={() => setStep('main')}>
            Back
          </button>
        </div>
      )}
      <div className="absolute bottom-3 text-xs opacity-60">Best: {getScores()[0] ? getScores()[0].score.toLocaleString() : '—'} · WASD + mouse · Touch supported</div>
      {modal === 'settings' && <Settings game={game} ui={ui} onClose={() => setModal(null)} />}
      {modal === 'scores' && <Scores onClose={() => setModal(null)} />}
      {modal === 'controls' && <Controls onClose={() => setModal(null)} />}
    </div>
  );
}

export function Pause({ game, ui }: { game: Game; ui: UIState }) {
  const [modal, setModal] = useState<'settings' | 'scores' | 'controls' | null>(null);
  const [music, setMusic] = useState(sound.musicOn);
  const [mute, setMute] = useState(sound.muted);
  if (ui.mode !== 'paused') return null;
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/60 pe fade-in" data-ui>
      <div className="panel p-7 flex flex-col gap-3 items-center">
        <div className="display text-4xl text-[#ff2d95] neon-text">PAUSED</div>
        <div className="text-sm opacity-80 mb-1">
          Score {ui.score.toLocaleString()} · {fmtMoney(ui.cash)}
        </div>
        <button className="btn gold" onClick={() => game.resume()}>
          Resume
        </button>
        <button className="btn alt" onClick={() => setModal('settings')}>
          设置 Settings ({ui.touch ? '手机' : '电脑'})
        </button>
        <button className="btn alt" onClick={() => setModal('controls')}>
          Controls
        </button>
        <button className="btn alt" onClick={() => setModal('scores')}>
          High scores
        </button>
        <div className="flex gap-2">
          <button className="btn alt !min-w-0 !px-4 !text-sm" onClick={() => { sound.musicOn = !sound.musicOn; setMusic(sound.musicOn); }}>
            Music {music ? 'On' : 'Off'}
          </button>
          <button className="btn alt !min-w-0 !px-4 !text-sm" onClick={() => { sound.setMuted(!sound.muted); setMute(sound.muted); }}>
            Sound {mute ? 'Off' : 'On'}
          </button>
        </div>
        <button className="btn" onClick={() => game.quitToTitle()}>
          Quit to title
        </button>
        <div className="text-xs opacity-60 max-w-xs text-center">Progress is saved at safehouses (blue house markers) — your score is recorded when you quit.</div>
      </div>
      {modal === 'settings' && <Settings game={game} ui={ui} onClose={() => setModal(null)} />}
      {modal === 'scores' && <Scores onClose={() => setModal(null)} />}
      {modal === 'controls' && <Controls onClose={() => setModal(null)} />}
    </div>
  );
}

export function Dialog({ game, ui }: { game: Game; ui: UIState }) {
  const d = ui.dialog;
  if (!d || ui.mode !== 'dialog') return null;
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/55 pe fade-in" data-ui>
      <div className="panel p-6 w-[min(460px,94vw)] max-h-[88vh] overflow-auto" data-scroll>
        <div className="display text-2xl text-[#38e8ff] neon-text text-center">{d.title}</div>
        {d.lines?.map((l, i) => (
          <div key={i} className="text-center opacity-85 mt-1">
            {l}
          </div>
        ))}
        <div className="flex flex-col gap-2 mt-4">
          {d.options.map((o) => (
            <button key={o.id} className={`btn ${o.id === 'close' ? 'alt' : ''} ${o.disabled ? 'disabled' : ''}`} disabled={o.disabled} onClick={() => game.dialogChoose(o.id)}>
              {o.label}
              {o.sub && <div className="text-[11px] opacity-80 font-sans normal-case tracking-normal font-semibold">{o.sub}</div>}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function MapScreen({ game, ui }: { game: Game; ui: UIState }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const view = useRef({ cx: 0, cz: 0, zoom: 0.62 });
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const [, force] = useState(0);
  const open = ui.mode === 'map';
  useEffect(() => {
    if (!open) return;
    const p = game.player;
    view.current = { cx: p.x, cz: p.z, zoom: Math.max(0.5, Math.min(innerWidth, innerHeight) / 1500) };
    let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const c = ref.current;
      if (!c) return;
      if (c.width !== innerWidth || c.height !== innerHeight) {
        c.width = innerWidth;
        c.height = innerHeight;
      }
      game.mapDraw.full(c.getContext('2d')!, c.width, c.height, view.current);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [open, game]);
  if (!open) return null;
  const lists = MISSIONS.filter((m) => game.missions.avail(m));
  return (
    <div className="fixed inset-0 z-30 pe" data-ui>
      <canvas
        ref={ref}
        className="absolute inset-0 w-full h-full"
        style={{ cursor: 'crosshair', touchAction: 'none' }}
        onPointerDown={(e) => {
          drag.current = { x: e.clientX, y: e.clientY, moved: false };
          (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          const dx = e.clientX - d.x,
            dy = e.clientY - d.y;
          if (Math.abs(dx) + Math.abs(dy) > 3) d.moved = true;
          view.current.cx -= dx / view.current.zoom;
          view.current.cz -= dy / view.current.zoom;
          d.x = e.clientX;
          d.y = e.clientY;
        }}
        onPointerUp={(e) => {
          const d = drag.current;
          drag.current = null;
          if (d && !d.moved) {
            if (e.button === 2) game.waypoint = null;
            else {
              const w = game.mapDraw.screenToWorld(e.clientX, e.clientY, innerWidth, innerHeight, view.current);
              game.waypoint = { x: w.x, z: w.z };
              game.toast('GPS waypoint set', '#ff88ff');
              game.missions.routeT = 0;
            }
            force((n) => n + 1);
          }
        }}
        onWheel={(e) => {
          view.current.zoom = Math.max(0.3, Math.min(3.2, view.current.zoom * (e.deltaY > 0 ? 0.88 : 1.14)));
        }}
      />
      <div className="absolute left-3 top-3 panel p-3 w-[min(300px,70vw)] max-h-[80vh] overflow-auto" data-scroll>
        <div className="display text-xl text-[#ffd23d]">MIRAGE CITY</div>
        <div className="text-xs opacity-70 mb-2">Click to set a GPS waypoint · right-click clears · drag to pan · wheel to zoom</div>
        {Object.entries(STORIES)
          .filter(([k]) => k !== '?')
          .map(([k, s]) => {
            const all = MISSIONS.filter((m) => m.story === k);
            const done = all.filter((m) => game.done.has(m.id)).length;
            return (
              <div key={k} className="flex items-center gap-2 text-[13px] py-0.5">
                <span className="inline-flex items-center justify-center rounded-full font-bold text-black" style={{ background: s.color, width: 22, height: 22 }}>
                  {k}
                </span>
                <span className="font-semibold">{s.name}</span>
                <span className="ml-auto opacity-70">
                  {done}/{all.length}
                </span>
              </div>
            );
          })}
        <div className="mt-2 text-xs font-bold uppercase tracking-widest opacity-60">Available</div>
        {lists.slice(0, 14).map((m) => (
          <div key={m.id} className="text-[13px]" style={{ color: STORIES[m.story].color }}>
            {m.id} · {m.title}
          </div>
        ))}
        <div className="mt-2 text-xs font-bold uppercase tracking-widest opacity-60">Properties</div>
        {PROPERTIES.map((p) => (
          <div key={p.id} className="text-[13px] flex justify-between gap-2">
            <span>{p.name}</span>
            <span style={{ color: game.props.has(p.id) ? '#7dff9a' : game.done.has(p.req) ? '#ffd23d' : '#888' }}>{game.props.has(p.id) ? 'OWNED' : game.done.has(p.req) ? fmtMoney(p.price) : 'LOCKED'}</span>
          </div>
        ))}
        <button className="btn alt mt-3 !min-w-0 w-full" onClick={() => game.openMap(false)}>
          Close map (M)
        </button>
      </div>
      <div className="absolute right-3 bottom-3 panel px-3 py-2 text-xs flex flex-wrap gap-x-3 gap-y-1 max-w-[320px]">
        <span><b style={{ color: '#ffcc33' }}>●</b> Mission</span>
        <span><b style={{ color: '#fff' }}>●</b> ? Encounter</span>
        <span><b style={{ color: '#55ff77' }}>■</b> Property</span>
        <span><b style={{ color: '#6aa8ff' }}>⌂</b> Safehouse</span>
        <span><b style={{ color: '#ff6a6a' }}>✦</b> Guns</span>
        <span><b style={{ color: '#ffdd44' }}>●</b> Objective</span>
        <span><b style={{ color: '#ff44ff' }}>◆</b> Waypoint</span>
      </div>
    </div>
  );
}
