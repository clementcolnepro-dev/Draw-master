import { useEffect, useRef, useState } from 'react';
import { useProgress } from '../lib/progress';
import {
  AGES,
  BODIES,
  FRAMES,
  KINDS,
  RATINGS,
  CLOTHES,
  POSITIONS,
  SEX,
  addMyPoses,
  emptyFilter,
  fetchPoses,
  isAdultOnly,
  isAdultOnlyPiece,
  piecesFor,
  isMinor,
  loadFilter,
  loadMyPoses,
  matches,
  saveFilter,
  saveMyPoses,
  shrinkPhoto,
  type PoseFilter,
  type PosePhoto,
  type PoseRecord
} from '../lib/poses';
import PoseLibrary, { ChipGroup } from './PoseLibrary';

const presets = [30, 60, 120, 300, 600];
const label = (s: number) => (s < 60 ? `${s} s` : `${s / 60} min`);

type WakeLockSentinelLike = { release: () => Promise<void> };

function beep(ctx: AudioContext | null, f = 880, d = 0.18) {
  if (!ctx) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.frequency.value = f;
  g.gain.setValueAtTime(0.25, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + d);
  o.connect(g).connect(ctx.destination);
  o.start();
  o.stop(ctx.currentTime + d);
}

/** Plein écran natif quand le navigateur le permet (Android, ordinateur, iPad). Sur iPhone, l'app installée est déjà sans barre de Safari : l'affichage fixe suffit. */
function enterFullscreen() {
  const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
  try {
    if (document.fullscreenElement) return;
    if (el.requestFullscreen) el.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
    else el.webkitRequestFullscreen?.();
  } catch {
    /* non disponible */
  }
}
function exitFullscreen() {
  const d = document as Document & { webkitExitFullscreen?: () => void; webkitFullscreenElement?: Element };
  try {
    if (d.fullscreenElement) d.exitFullscreen().catch(() => {});
    else if (d.webkitFullscreenElement) d.webkitExitFullscreen?.();
  } catch {
    /* non disponible */
  }
}

export default function Timer() {
  const { logExercise } = useProgress();
  const [dur, setDur] = useState(60);
  const [rounds, setRounds] = useState(10);
  const [pause, setPause] = useState(5);
  const [state, setState] = useState<'idle' | 'run' | 'rest' | 'paused' | 'done'>('idle');
  const [round, setRound] = useState(1);
  const [left, setLeft] = useState(0);
  const prevState = useRef<'run' | 'rest'>('run');
  const audio = useRef<AudioContext | null>(null);
  const wake = useRef<WakeLockSentinelLike | null>(null);
  const end = useRef(0);
  const [photos, setPhotos] = useState<PosePhoto[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [mirror, setMirror] = useState(false);
  const [hud, setHud] = useState(true);
  const hudTimer = useRef<ReturnType<typeof setTimeout>>();
  const [myCount, setMyCount] = useState(0);
  const [all, setAll] = useState<PoseRecord[]>([]);
  const [filter, setFilterState] = useState<PoseFilter>(loadFilter);
  const [library, setLibrary] = useState<string[] | null>(null);
  const setFilter = (f: PoseFilter) => {
    setFilterState(f);
    saveFilter(f);
  };
  const refresh = () =>
    loadMyPoses().then((l) => {
      setAll(l);
      setMyCount(l.length);
    });
  const matching = all.filter((r) => matches(r, filter)).length;
  const filtered = filter.kind.length + filter.frame.length + filter.rating.length + filter.sex.length + filter.age.length + filter.body.length + filter.clothes.length + filter.pieces.length + filter.position.length > 0;
  const [adding, setAdding] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const addPhotos = async (files: File[]) => {
    if (!files.length) return;
    setAdding(true);
    try {
      const imgs: Blob[] = [];
      for (const f of files) if (f.type.startsWith('image/')) imgs.push(await shrinkPhoto(f));
      const added = await addMyPoses(imgs);
      await refresh();
      // Propose tout de suite de classer les nouvelles photos (facultatif).
      if (added.length) setLibrary(added.map((r) => r.id));
    } catch {
      setError('Impossible d’enregistrer ces photos sur le téléphone.');
    } finally {
      setAdding(false);
    }
  };
  const clearPhotos = async () => {
    if (!window.confirm('Effacer toutes tes photos de modèles ?')) return;
    await saveMyPoses([]);
    await refresh();
  };

  const photo = photos.length ? photos[(round - 1) % photos.length] : undefined;
  const nextPhoto = photos.length ? photos[round % photos.length] : undefined;
  // Précharge la photo suivante pendant le croquis en cours.
  useEffect(() => {
    if (nextPhoto) new Image().src = nextPhoto.url;
  }, [nextPhoto?.url]);

  const lock = async () => {
    try {
      wake.current = await (navigator as unknown as { wakeLock?: { request: (t: string) => Promise<WakeLockSentinelLike> } }).wakeLock?.request('screen') ?? null;
    } catch {
      /* non disponible */
    }
  };
  const unlock = () => {
    wake.current?.release().catch(() => {});
    wake.current = null;
  };

  const start = async () => {
    setError('');
    // Le plein écran doit être demandé pendant le toucher, avant tout chargement.
    if (matching > 0) enterFullscreen();
    // Le son doit être activé pendant le toucher, avant tout chargement (exigence iOS).
    try {
      audio.current = audio.current || new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
      audio.current.resume();
    } catch {
      audio.current = null;
    }
    let list: PosePhoto[] = [];
    {
      setLoading(true);
      try {
        list = await fetchPoses(rounds, filter);
        if (!list.length)
          throw new Error(myCount ? 'Aucune photo ne correspond à ces critères : retire un filtre ou classe tes photos.' : 'Ajoute d’abord quelques photos.');
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Impossible de charger les photos.');
        exitFullscreen();
        return;
      } finally {
        setLoading(false);
      }
      // Attend la première photo pour ne pas lancer le chrono sur un écran vide.
      await new Promise<void>((res) => {
        const img = new Image();
        img.onload = img.onerror = () => res();
        img.src = list[0].url;
        setTimeout(res, 6000);
      });
    }
    setPhotos(list);
    setRound(1);
    setLeft(dur);
    end.current = Date.now() + dur * 1000;
    setState('run');
    beep(audio.current, 660);
    lock();
  };

  useEffect(() => {
    if (state !== 'run' && state !== 'rest') return;
    const t = setInterval(() => {
      const l = Math.max(0, Math.ceil((end.current - Date.now()) / 1000));
      setLeft(l);
      if (l <= 3 && l > 0 && state === 'run') beep(audio.current, 520, 0.08);
      if (l === 0) {
        if (state === 'run') {
          navigator.vibrate?.(200);
          beep(audio.current, 990, 0.35);
          if (round >= rounds) {
            setState('done');
            unlock();
            exitFullscreen();
            logExercise('croquis', `Croquis rapides : ${rounds} × ${label(dur)}`);
          } else if (pause > 0) {
            end.current = Date.now() + pause * 1000;
            setLeft(pause);
            setState('rest');
          } else {
            setRound((r) => r + 1);
            end.current = Date.now() + dur * 1000;
            setLeft(dur);
          }
        } else {
          setRound((r) => r + 1);
          end.current = Date.now() + dur * 1000;
          setLeft(dur);
          setState('run');
          beep(audio.current, 660);
        }
      }
    }, 200);
    return () => clearInterval(t);
  }, [state, round, rounds, dur, pause, logExercise]);

  useEffect(() => () => {
    unlock();
    exitFullscreen();
  }, []);

  const togglePause = () => {
    if (state === 'paused') {
      end.current = Date.now() + left * 1000;
      setState(prevState.current);
    } else if (state === 'run' || state === 'rest') {
      prevState.current = state;
      setState('paused');
    }
  };
  const skip = () => {
    end.current = Date.now();
  };
  // Revient à la pose précédente (ou reprend la pose en cours pendant la pause entre deux croquis).
  const back = () => {
    const wasPaused = state === 'paused';
    const cur = wasPaused ? prevState.current : state;
    if (cur === 'run' && round <= 1) return;
    if (cur === 'run') setRound((r) => Math.max(1, r - 1));
    end.current = Date.now() + dur * 1000;
    setLeft(dur);
    if (wasPaused) prevState.current = 'run';
    else setState('run');
  };

  // Loupe : garder le doigt appuyé sur la photo pour zoomer à cet endroit.
  const [zoom, setZoom] = useState<{ x: number; y: number; dy: number } | null>(null);
  const [zoomLevel, setZoomLevel] = useState(() => Number(localStorage.getItem('dm-croquis-zoom')) || 2.5);
  const pressTimer = useRef<ReturnType<typeof setTimeout>>();
  const pressPos = useRef({ x: 0, y: 0 });
  const zoomed = useRef(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const relPos = (e: React.PointerEvent) => {
    const b = stageRef.current!.getBoundingClientRect();
    // L'endroit zoomé s'affiche au-dessus du doigt (en dessous s'il est tout en haut de l'écran).
    const off = Math.min(140, b.height * 0.18);
    const dy = e.clientY - b.top < off + 60 ? off : -off;
    return { x: ((e.clientX - b.left) / b.width) * 100, y: ((e.clientY - b.top) / b.height) * 100, dy };
  };
  const onPressDown = (e: React.PointerEvent) => {
    zoomed.current = false;
    pressPos.current = { x: e.clientX, y: e.clientY };
    const pos = relPos(e);
    clearTimeout(pressTimer.current);
    pressTimer.current = setTimeout(() => {
      zoomed.current = true;
      setZoom(pos);
      navigator.vibrate?.(15);
    }, 250);
  };
  const onPressMove = (e: React.PointerEvent) => {
    if (zoom) setZoom(relPos(e));
    else if (Math.hypot(e.clientX - pressPos.current.x, e.clientY - pressPos.current.y) > 12) clearTimeout(pressTimer.current);
  };
  const onPressEnd = () => {
    clearTimeout(pressTimer.current);
    setZoom(null);
  };
  const cycleZoom = () => {
    const next = zoomLevel >= 4 ? 1.5 : zoomLevel >= 2.5 ? 4 : 2.5;
    setZoomLevel(next);
    try {
      localStorage.setItem('dm-croquis-zoom', String(next));
    } catch {
      /* rien */
    }
  };
  const stop = () => {
    setState('idle');
    unlock();
    exitFullscreen();
  };

  const active = photos.length > 0 && (state === 'run' || state === 'rest' || state === 'paused');

  // Bloque le défilement de la page derrière la photo en plein écran.
  useEffect(() => {
    if (!active) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [active]);

  // Les commandes se masquent seules après quelques secondes pour laisser toute la place à la photo.
  const showHud = () => {
    setHud(true);
    clearTimeout(hudTimer.current);
    hudTimer.current = setTimeout(() => setHud(false), 3500);
  };
  useEffect(() => {
    if (active) showHud();
    return () => clearTimeout(hudTimer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);
  // Toujours visibles en pause.
  useEffect(() => {
    if (state === 'paused') {
      clearTimeout(hudTimer.current);
      setHud(true);
    }
  }, [state]);
  const toggleHud = () => {
    if (hud && state !== 'paused') {
      clearTimeout(hudTimer.current);
      setHud(false);
    } else showHud();
  };

  const mm = Math.floor(left / 60);
  const ss = String(left % 60).padStart(2, '0');

  if (state === 'idle' || state === 'done')
    return (
      <>
        {error && <div className="card notice error-notice">{error}</div>}
        {state === 'done' && <div className="card notice">Séance terminée : {rounds} croquis de {label(dur)}. Elle a été ajoutée à tes exercices.</div>}
        <div className="form">
          <p className="tiny muted">Tes propres photos de référence (par exemple des nus académiques), tirées au hasard. Elles restent sur ce téléphone.</p>
          <div className="card my-poses">
            <div className="row between">
              <b>Mes photos de modèles</b>
              <span className="tiny">
                {myCount} photo{myCount > 1 ? 's' : ''}
              </span>
            </div>
            <div className="row wrap">
              <button className="btn small" onClick={() => fileInput.current?.click()} disabled={adding}>
                {adding ? 'Ajout en cours…' : '＋ Ajouter des photos'}
              </button>
              {myCount > 0 && (
                <button className="btn ghost small" onClick={() => setLibrary([])}>
                  Classer mes photos
                </button>
              )}
              {myCount > 0 && (
                <button className="btn ghost small" onClick={clearPhotos}>
                  Tout effacer
                </button>
              )}
            </div>
            <input
              ref={fileInput}
              type="file"
              accept="image/*"
              multiple
              className="visually-hidden"
              onChange={(e) => {
                const files = Array.from(e.target.files || []);
                e.target.value = '';
                addPhotos(files);
              }}
            />
          </div>
          {library && (
            <PoseLibrary
              initialSelection={library}
              onClose={() => {
                setLibrary(null);
                refresh();
              }}
            />
          )}
          {myCount > 0 && !library && (
            <div className="card pose-filter">
              <div className="row between">
                <b>Type de modèle</b>
                {filtered && (
                  <button className="chip" onClick={() => setFilter(emptyFilter())}>
                    Réinitialiser
                  </button>
                )}
              </div>
              <p className="tiny">Facultatif : sans choix, toutes les photos sont utilisées. Plusieurs choix possibles par critère.</p>
              <ChipGroup label="Type" options={KINDS} value={filter.kind} onChange={(kind) => setFilter({ ...filter, kind })} />
              <ChipGroup
                label="Contenu"
                options={RATINGS}
                value={filter.rating}
                onChange={(rating) => setFilter({ ...filter, rating })}
                disabled={(v) => v === 'plus18' && filter.age.some(isMinor)}
              />
              <ChipGroup label="Cadrage" options={FRAMES} value={filter.frame} onChange={(frame) => setFilter({ ...filter, frame })} />
              <ChipGroup label="Sexe" options={SEX} value={filter.sex} onChange={(sex) => setFilter({ ...filter, sex })} />
              <ChipGroup
                label="Âge"
                options={AGES}
                value={filter.age}
                onChange={(age) => setFilter({ ...filter, age })}
                disabled={(a) => isMinor(a) && (filter.rating.includes('plus18') || filter.clothes.some(isAdultOnly) || filter.pieces.some(isAdultOnlyPiece))}
              />
              <ChipGroup label="Corpulence" options={BODIES} value={filter.body} onChange={(body) => setFilter({ ...filter, body })} />
              <ChipGroup
                label="Niveau de tenue"
                options={CLOTHES}
                value={filter.clothes}
                onChange={(clothes) => {
                  const ok = new Set(piecesFor(clothes).map((p) => p.v));
                  setFilter({ ...filter, clothes, pieces: filter.pieces.filter((p) => ok.has(p)) });
                }}
                disabled={(c) => isAdultOnly(c) && filter.age.some(isMinor)}
              />
              {piecesFor(filter.clothes).length > 0 && (
                <ChipGroup
                  label="Vêtements"
                  options={piecesFor(filter.clothes)}
                  value={filter.pieces}
                  onChange={(pieces) => setFilter({ ...filter, pieces })}
                  disabled={(p) => isAdultOnlyPiece(p) && filter.age.some(isMinor)}
                />
              )}
              <ChipGroup label="Position" options={POSITIONS} value={filter.position} onChange={(position) => setFilter({ ...filter, position })} />
              <p className={matching ? 'tiny' : 'tiny error'}>
                {matching} photo{matching > 1 ? 's' : ''} sur {myCount} correspond{matching > 1 ? 'ent' : ''}
                {filtered && all.some((r) => !r.frame && !r.sex && !r.age && !r.body && !r.clothes && !r.pieces?.length && !r.position) ? ' (les photos non classées sont exclues quand un filtre est actif)' : ''}
              </p>
            </div>
          )}
        </div>
        <p className="small muted">Pour chaque pose : ligne d’action d’abord, puis grandes masses. Pas de détails !</p>
        <div className="form">
          <span className="label">Durée par croquis</span>
          <div className="chips">
            {presets.map((p) => (
              <button key={p} className={dur === p ? 'chip on' : 'chip'} onClick={() => setDur(p)}>
                {label(p)}
              </button>
            ))}
          </div>
          <label>
            Nombre de croquis : {rounds}
            <input type="range" min={1} max={30} value={rounds} onChange={(e) => setRounds(+e.target.value)} />
          </label>
          <label>
            Pause entre deux croquis : {pause} s
            <input type="range" min={0} max={30} value={pause} onChange={(e) => setPause(+e.target.value)} />
          </label>
        </div>
        <p className="tiny muted">Durée totale ≈ {Math.round((rounds * dur + (rounds - 1) * pause) / 60)} min</p>
        <button className="btn wide" onClick={start} disabled={loading || (myCount > 0 && matching === 0)}>
          {loading ? 'Chargement des photos…' : '▶ Démarrer'}
        </button>
      </>
    );

  if (photos.length) {
    const shown = state === 'rest' ? nextPhoto : photo;
    const total = state === 'rest' ? pause : dur;
    const pct = total ? Math.min(100, (left / total) * 100) : 0;
    return (
      <div className={`pose-full ${state}${hud ? '' : ' hud-off'}`}>
        <div
          ref={stageRef}
          className={state === 'rest' ? 'pose-stage resting' : 'pose-stage'}
          onClick={() => {
            if (!zoomed.current) toggleHud();
            zoomed.current = false;
          }}
          onPointerDown={onPressDown}
          onPointerMove={onPressMove}
          onPointerUp={onPressEnd}
          onPointerCancel={onPressEnd}
          onPointerLeave={onPressEnd}
          onContextMenu={(e) => e.preventDefault()}
        >
          <div
            className={zoom ? 'pose-zoom on' : 'pose-zoom'}
            style={zoom ? { transformOrigin: `${zoom.x}% ${zoom.y}%`, transform: `translateY(${zoom.dy}px) scale(${zoomLevel})` } : undefined}
          >
            {shown && <img src={shown.url} alt="Modèle à dessiner" draggable={false} style={mirror ? { transform: 'scaleX(-1)' } : undefined} />}
          </div>
          {state === 'rest' && <div className="pose-next">Pose suivante dans {left} s</div>}
        </div>

        <div className="pose-bar" aria-hidden="true">
          <span style={{ width: `${pct}%` }} />
        </div>
        <div className="pose-mini" aria-live="polite">
          {mm}:{ss}
        </div>

        <div className="pose-hud top">
          <span>
            Croquis {round} / {rounds}
          </span>
          <span className="pose-clock">
            {mm}:{ss}
          </span>
          <span>{state === 'rest' ? 'Pause' : state === 'paused' ? 'En pause' : 'Dessine !'}</span>
        </div>

        <div className="pose-hud bottom" onClick={showHud}>
          <div className="row center">
            <button className="btn ghost small" onClick={togglePause}>
              {state === 'paused' ? '▶ Reprendre' : '❚❚ Pause'}
            </button>
            <button className="btn ghost small" onClick={back} disabled={state !== 'rest' && !(state === 'paused' && prevState.current === 'rest') && round <= 1}>
              ⏮ Précédent
            </button>
            <button className="btn ghost small" onClick={skip}>
              ⏭ Suivant
            </button>
            <button className="btn ghost small" onClick={() => setMirror((m) => !m)}>
              ⇋ Miroir
            </button>
            <button className="btn ghost small" onClick={cycleZoom}>
              🔍 ×{zoomLevel}
            </button>
            <button className="btn danger small" onClick={stop}>
              ■ Arrêter
            </button>
          </div>
          <p className="tiny muted">Touche la photo pour afficher ou masquer les commandes. Garde le doigt appuyé pour zoomer.</p>
        </div>
      </div>
    );
  }

  return (
    <div className={`timer ${state}`}>
      <div className="tiny">
        Croquis {round} / {rounds}
      </div>
      <div className="clock" aria-live="polite">
        {mm}:{ss}
      </div>
      <div className="tiny">{state === 'rest' ? 'Pause — change de photo' : state === 'paused' ? 'En pause' : 'Dessine !'}</div>
      <div className="row center">
        <button className="btn ghost" onClick={togglePause}>
          {state === 'paused' ? '▶ Reprendre' : '❚❚ Pause'}
        </button>
        <button className="btn ghost" onClick={skip}>
          ⏭ Suivant
        </button>
        <button className="btn danger" onClick={stop}>
          ■ Arrêter
        </button>
      </div>
    </div>
  );
}
