import { useEffect, useRef, useState } from 'react';
import { Game } from './game/Game';
import type { UIState } from './game/Game';
import { input } from './game/input';
import Hud from './ui/Hud';
import Touch from './ui/Touch';
import { Title, Pause, Dialog, MapScreen } from './ui/Screens';

export default function App() {
  const host = useRef<HTMLDivElement>(null);
  const [game, setGame] = useState<Game | null>(null);
  const [ui, setUI] = useState<UIState | null>(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!host.current || game) return;
    try {
      const g = new Game(host.current);
      (window as unknown as { __game: Game }).__game = g;
      g.listeners.add(() => setUI({ ...g.ui }));
      setGame(g);
      setUI({ ...g.ui });
    } catch (e) {
      console.error(e);
      setErr(String(e));
    }
  }, [game]);

  useEffect(() => {
    if (!game) return;
    const onClick = () => {
      if (game.mode === 'play' && !input.touchMode && !document.pointerLockElement) game.renderer.domElement.requestPointerLock?.();
    };
    game.renderer.domElement.addEventListener('click', onClick);
    return () => game.renderer.domElement.removeEventListener('click', onClick);
  }, [game]);

  return (
    <div className="fixed inset-0 bg-black">
      <div ref={host} className="absolute inset-0" />
      {err && <div className="absolute inset-0 flex items-center justify-center text-center p-6 text-red-300 z-50">Could not start the 3D engine (WebGL required).<br />{err}</div>}
      {game && ui && (
        <>
          <Hud game={game} ui={ui} />
          {ui.touch && ui.mode !== 'title' && (ui.mode === 'play' || ui.mode === 'cut') && <Touch ui={ui} />}
          {ui.touch && (ui.mode === 'dead' || ui.mode === 'busted') && <div className="fixed inset-0 z-20" onPointerDown={() => input.tap('RespawnBtn')} />}
          <Title game={game} ui={ui} />
          <Pause game={game} ui={ui} />
          <Dialog game={game} ui={ui} />
          <MapScreen game={game} ui={ui} />
        </>
      )}
    </div>
  );
}
