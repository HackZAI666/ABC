import { useEffect, useRef } from 'react';
import type { Game, UIState } from '../game/Game';
import { fmtMoney } from '../game/util';

const WICON: Record<string, string> = { fists: '👊', pistol: '🔫', smg: '🔫', shotgun: '💥', rifle: '🎯', sniper: '🔭', rpg: '🚀', grenade: '💣' };
const WNAME = ['Fists', 'Pistol', 'Micro SMG', 'Shotgun', 'Assault Rifle', 'Sniper', 'RPG', 'Grenade'];
const WID = ['fists', 'pistol', 'smg', 'shotgun', 'rifle', 'sniper', 'rpg', 'grenade'];

function Minimap({ game, size }: { game: Game; size: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    c.width = size * dpr;
    c.height = size * dpr;
    const ctx = c.getContext('2d')!;
    ctx.scale(dpr, dpr);
    let raf = 0,
      n = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      if ((n++ & 1) === 0 && game.mode !== 'title' && game.mode !== 'paused' && game.mode !== 'map') game.mapDraw.mini(ctx, size);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [game, size]);
  return <canvas ref={ref} style={{ width: size, height: size }} className="rounded-full shadow-[0_0_24px_rgba(255,45,149,0.45)]" />;
}

function Wheel({ ui }: { ui: UIState }) {
  const idx = ui.wheel?.index ?? 0;
  const R = 150,
    r0 = 52;
  const seg = (i: number) => {
    const a0 = ((i * 45 - 22.5 - 90) * Math.PI) / 180,
      a1 = ((i * 45 + 22.5 - 90) * Math.PI) / 180;
    const p = (r: number, a: number) => `${R + Math.cos(a) * r},${R + Math.sin(a) * r}`;
    return `M${p(r0, a0)} L${p(R - 4, a0)} A${R - 4},${R - 4} 0 0 1 ${p(R - 4, a1)} L${p(r0, a1)} A${r0},${r0} 0 0 0 ${p(r0, a0)}Z`;
  };
  return (
    <div className="fixed inset-0 flex items-center justify-center fade-in" style={{ background: 'radial-gradient(circle, rgba(0,0,0,0.15), rgba(0,0,0,0.55))' }}>
      <div className="relative" style={{ width: R * 2, height: R * 2 }}>
        <svg width={R * 2} height={R * 2}>
          {WID.map((_, i) => (
            <path key={i} d={seg(i)} className="wheel-seg" fill={i === idx ? 'rgba(255,45,149,0.8)' : ui.owned[i] ? 'rgba(14,16,40,0.85)' : 'rgba(14,16,40,0.4)'} stroke={i === idx ? '#fff' : 'rgba(255,255,255,0.25)'} strokeWidth={i === idx ? 3 : 1} />
          ))}
        </svg>
        {WID.map((w, i) => {
          const a = ((i * 45 - 90) * Math.PI) / 180;
          const x = R + Math.cos(a) * 100,
            y = R + Math.sin(a) * 100;
          return (
            <div key={w} className="absolute text-center" style={{ left: x - 30, top: y - 22, width: 60, opacity: ui.owned[i] ? 1 : 0.25, transform: i === idx ? 'scale(1.25)' : 'none', transition: 'transform .1s' }}>
              <div style={{ fontSize: 26, lineHeight: 1 }}>{WICON[w]}</div>
              <div className="text-[10px] font-bold uppercase tracking-wide">{WNAME[i]}</div>
            </div>
          );
        })}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="display text-center text-sm" style={{ width: 90, color: '#ffd23d' }}>
            {WNAME[idx]}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Hud({ game, ui }: { game: Game; ui: UIState }) {
  const mob = ui.touch;
  const msize = mob ? 118 : 172;
  const playing = ui.mode !== 'title';
  if (!playing) return null;
  const w = ui.weapon;
  const showAmmo = !w.melee;
  const dead = ui.mode === 'dead' || ui.mode === 'busted';
  return (
    <div className="ui-layer">
      {/* damage vignette */}
      <div className="absolute inset-0" style={{ background: 'radial-gradient(ellipse at center, transparent 45%, rgba(255,0,20,0.85))', opacity: Math.min(1, ui.hurt * 0.9 + (ui.hp < 25 && !dead ? 0.35 : 0)), transition: 'opacity .15s' }} />
      {ui.wanted > 0 && ui.flash && <div className="absolute inset-0 flashing" style={{ boxShadow: 'inset 0 0 90px rgba(70,110,255,0.55), inset 0 0 40px rgba(255,40,40,0.4)' }} />}
      {dead && <div className="absolute inset-0" style={{ background: 'rgba(0,0,0,0.35)', backdropFilter: 'grayscale(0.9) contrast(1.1)' }} />}

      {ui.letterbox && (
        <>
          <div className="absolute top-0 left-0 right-0 bg-black" style={{ height: '12vh' }} />
          <div className="absolute bottom-0 left-0 right-0 bg-black" style={{ height: '12vh' }} />
          <div className="absolute top-[13vh] right-6 text-xs opacity-70 fade-in">{mob ? 'Tap to continue' : 'Space / click: next · Esc: skip'}</div>
        </>
      )}

      {/* top-left: minimap & vitals */}
      {!ui.letterbox && (
        <div className="absolute left-3 top-3 select-none">
          <div className="relative" style={{ width: msize, height: msize }}>
            <Minimap game={game} size={msize} />
            <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 px-2 py-0.5 text-[11px] font-bold rounded bg-black/70 whitespace-nowrap border border-white/20">{ui.time}</div>
          </div>
          <div className="mt-3" style={{ width: msize }}>
            <div className="bar mb-1">
              <div style={{ width: `${ui.hp}%`, background: ui.hp < 30 ? '#ff3344' : 'linear-gradient(90deg,#27d95a,#9bff6a)' }} />
            </div>
            {ui.armor > 0 && (
              <div className="bar">
                <div style={{ width: `${ui.armor}%`, background: 'linear-gradient(90deg,#2e86ff,#7fd0ff)' }} />
              </div>
            )}
            <div className="mt-1 text-[13px] font-bold uppercase tracking-wider text-cyan-200 neon-text" style={{ textShadow: '0 0 8px #38e8ff' }}>
              {ui.area}
            </div>
            {ui.gps && <div className="text-xs text-red-300 font-bold">GPS · {ui.gps}</div>}
          </div>
        </div>
      )}

      {/* top-right: money / weapon / wanted */}
      {!ui.letterbox && (
        <div className="absolute right-4 top-3 text-right select-none">
          <div className="display text-3xl text-[#7dff9a]" style={{ textShadow: '0 0 12px rgba(80,255,130,0.6), 2px 2px 0 #052' }}>
            {fmtMoney(ui.cash)}
          </div>
          <div className="text-xs opacity-80 font-semibold tracking-widest">SCORE {ui.score.toLocaleString()}</div>
          <div className={`mt-1 ${ui.flash ? 'flashing' : ''}`} style={{ minHeight: 34 }}>
            {Array.from({ length: 6 }).map((_, i) => (
              <span key={i} className="star" style={{ color: i < ui.wanted ? '#ffd23d' : 'rgba(255,255,255,0.18)' }}>
                ★
              </span>
            ))}
          </div>
          {ui.wanted > 0 && (
            <div className="bar ml-auto mt-0.5" style={{ width: 120 }}>
              <div style={{ width: `${ui.wantedCool * 100}%`, background: '#5aa0ff' }} />
            </div>
          )}
          {!ui.veh || ui.veh.kind === 'car' ? (
            <div className="mt-2 inline-flex items-center gap-2 px-3 py-1 panel">
              <span className="text-2xl">{WICON[w.id]}</span>
              <div className="text-left leading-tight">
                <div className="text-xs font-bold uppercase tracking-wider">{w.name}</div>
                {showAmmo && (
                  <div className="display text-lg">
                    {w.mag}
                    <span className="opacity-60 text-sm"> / {w.reserve}</span>
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </div>
      )}

      {/* toasts */}
      <div className="absolute right-4 top-[210px] flex flex-col items-end gap-1" style={{ marginTop: mob ? -50 : 0 }}>
        {ui.toasts.map((t) => (
          <div key={t.id} className="slide-in px-3 py-1 rounded panel text-sm font-bold" style={{ color: t.color || '#fff', borderColor: t.color || undefined }}>
            {t.text}
          </div>
        ))}
      </div>

      {/* mission panel */}
      {ui.mission && !ui.letterbox && (
        <div className="absolute left-3 slide-in panel overflow-hidden" style={{ bottom: mob ? 14 : 22, maxWidth: mob ? 250 : 380, borderLeft: `5px solid ${ui.mission.color}`, marginLeft: mob ? 136 : 0 }}>
          <div className="px-3 pt-2 text-[11px] font-bold tracking-widest uppercase" style={{ color: ui.mission.color }}>
            {ui.mission.id} · {ui.mission.story}
          </div>
          <div className="px-3 display text-base">{ui.mission.title}</div>
          <div className="px-3 pb-2 pt-1 text-[15px] font-semibold text-[#ffe9a8]">
            {ui.mission.obj}
            {ui.mission.timer > 0 && (
              <span className="ml-2 display" style={{ color: ui.mission.timer < 20 ? '#ff5a5a' : '#fff' }}>
                {Math.floor(ui.mission.timer / 60)}:{String(ui.mission.timer % 60).padStart(2, '0')}
              </span>
            )}
          </div>
        </div>
      )}

      {/* vehicle HUD */}
      {ui.veh && !ui.letterbox && (
        <div className="absolute right-4 panel px-4 py-2 text-right" style={{ bottom: mob ? 150 : 26 }}>
          <div className="text-xs uppercase tracking-widest opacity-70">{ui.veh.name}{ui.radio && <span className="text-pink-300"> · ♪ {ui.radio}</span>}</div>
          <div className="display text-4xl leading-none">
            {ui.veh.speed}
            <span className="text-sm opacity-60"> km/h</span>
          </div>
          {ui.veh.air && <div className="text-sm font-bold text-cyan-200">ALT {ui.veh.alt} m</div>}
          <div className="bar mt-1" style={{ width: 150, marginLeft: 'auto' }}>
            <div style={{ width: `${ui.veh.hp * 100}%`, background: ui.veh.hp < 0.3 ? '#ff3344' : '#ffd23d' }} />
          </div>
        </div>
      )}

      {/* hint */}
      {ui.hint && !ui.letterbox && !ui.sub && <div className="absolute left-1/2 -translate-x-1/2 px-4 py-1.5 rounded panel text-[15px] font-semibold" style={{ bottom: mob ? 70 : 90 }}>{ui.hint}</div>}

      {/* subtitles */}
      {ui.sub && (
        <div className="absolute left-1/2 -translate-x-1/2 text-center px-4 fade-in" style={{ bottom: ui.letterbox ? '14vh' : mob ? 62 : 70, maxWidth: 'min(820px, 92vw)', textShadow: '0 2px 6px #000, 0 0 3px #000' }}>
          <span className="text-lg md:text-xl font-bold" style={{ color: ui.sub.color || '#fff' }}>
            {ui.sub.who ? ui.sub.who + ': ' : ''}
          </span>
          <span className="text-lg md:text-xl font-semibold">{ui.sub.text}</span>
        </div>
      )}

      {/* crosshair */}
      {!ui.veh && !ui.letterbox && ui.aiming && !ui.scope && ui.weapon.id !== 'fists' && (
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2" style={{ width: 26, height: 26 }}>
          <div className="absolute inset-0 rounded-full border-2" style={{ borderColor: ui.lock ? '#ff3b3b' : 'rgba(255,255,255,0.85)', boxShadow: '0 0 6px #000' }} />
          <div className="absolute left-1/2 top-1/2 w-1 h-1 -ml-0.5 -mt-0.5 rounded-full bg-white" />
        </div>
      )}
      {ui.lock && (
        <div className="absolute" style={{ left: `${ui.lock.x * 100}%`, top: `${ui.lock.y * 100}%`, transform: 'translate(-50%,-50%) rotate(45deg)', width: 28, height: 28, border: '3px solid #ff3b3b', boxShadow: '0 0 10px #f00' }} />
      )}
      {ui.scope && (
        <div className="absolute inset-0" style={{ background: 'radial-gradient(circle at center, transparent 24%, #000 25%)' }}>
          <div className="absolute left-0 right-0 top-1/2 h-px bg-black/80" />
          <div className="absolute top-0 bottom-0 left-1/2 w-px bg-black/80" />
        </div>
      )}

      {/* boundary warning */}
      {ui.boundary && <div className="absolute top-[22%] left-1/2 -translate-x-1/2 display text-xl text-red-400 flashing text-center">LEAVING THE MIRAGE CITY AREA<div className="text-xs">Turn back</div></div>}

      {ui.wheel && <Wheel ui={ui} />}

      {/* banners */}
      {ui.banner && (
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
          {ui.banner.kind === 'wasted' || ui.banner.kind === 'busted' ? (
            <>
              <div className="display banner-in" style={{ fontSize: 'min(14vw,160px)', color: ui.banner.color, textShadow: '0 0 30px currentColor, 0 6px 0 #000' }}>
                {ui.banner.title}
              </div>
              <div className="fade-in text-lg font-bold tracking-wide mt-2" style={{ animationDelay: '0.6s' }}>{ui.banner.sub}</div>
              <button className="btn gold mt-5 pe" onClick={() => game.requestRespawn()}>Restart now</button>
            </>
          ) : (
            <>
              <div className="display banner-in" style={{ fontSize: 'min(10vw,84px)', color: ui.banner.color, textShadow: '0 0 24px currentColor, 0 4px 0 #000' }}>
                {ui.banner.title}
              </div>
              {ui.banner.sub && <div className="fade-in text-2xl font-bold mt-1" style={{ textShadow: '0 2px 0 #000' }}>{ui.banner.sub}</div>}
              {ui.banner.amount !== undefined && (
                <div className="display fade-in text-4xl mt-2 text-[#7dff9a]" style={{ textShadow: '0 0 16px rgba(120,255,150,.8)' }}>
                  {fmtMoney(ui.banner.amount)}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
