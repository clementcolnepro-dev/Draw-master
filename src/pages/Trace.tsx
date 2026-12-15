import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { PageHeader } from '../components/ui';
import { useProgress, useStudyTime } from '../lib/progress';
import { fetchPoses, loadFilter, loadMyPoses, saveFilter, type PoseFilter, type PosePhoto, type PoseRecord } from '../lib/poses';
import PoseFilterCard from '../tools/PoseFilterCard';

/**
 * Dessiner directement sur les photos de modèles : lignes d'action, formes de construction, sens des muscles…
 * En continu (on passe à la photo suivante quand on veut) ou chronométré.
 * Les traits sont gardés en coordonnées relatives à la photo : ils restent bien placés si l'écran tourne.
 */

type Tool = 'pen' | 'line' | 'ellipse' | 'eraser';
interface Stroke {
  tool: Exclude<Tool, 'eraser'>;
  color: string;
  /** Épaisseur en fraction de la largeur de la photo affichée. */
  w: number;
  /** Points en fraction de la photo (0–1). Ligne / ellipse : [début, fin]. */
  pts: [number, number][];
}
interface Page {
  strokes: Stroke[];
  undo: Stroke[][];
  redo: Stroke[][];
}

const COLORS = ['#ff3b30', '#0a84ff', '#30d158', '#ffd60a', '#bf5af2', '#ffffff', '#111111'];
const WIDTHS = [
  { l: 'Fin', v: 0.004 },
  { l: 'Moyen', v: 0.008 },
  { l: 'Épais', v: 0.016 }
];
const DURATIONS = [60, 120, 300, 600, 900];
const label = (s: number) => (s < 60 ? `${s} s` : `${s / 60} min`);
const PREF = 'dm-calque-prefs';

function loadPrefs() {
  try {
    return { mode: 'continu', dur: 300, rounds: 5, color: COLORS[0], width: WIDTHS[1].v, ...JSON.parse(localStorage.getItem(PREF) || '{}') } as {
      mode: 'continu' | 'chrono';
      dur: number;
      rounds: number;
      color: string;
      width: number;
    };
  } catch {
    return { mode: 'continu' as const, dur: 300, rounds: 5, color: COLORS[0], width: WIDTHS[1].v };
  }
}

function beep(ctx: AudioContext | null, f = 880, d = 0.25) {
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

function drawStroke(ctx: CanvasRenderingContext2D, s: Stroke, r: { x: number; y: number; w: number; h: number }) {
  const P = (p: [number, number]) => [r.x + p[0] * r.w, r.y + p[1] * r.h] as const;
  ctx.strokeStyle = s.color;
  ctx.lineWidth = Math.max(1, s.w * r.w);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  if (s.tool === 'ellipse' && s.pts.length === 2) {
    const [x1, y1] = P(s.pts[0]);
    const [x2, y2] = P(s.pts[1]);
    ctx.ellipse((x1 + x2) / 2, (y1 + y2) / 2, Math.abs(x2 - x1) / 2, Math.abs(y2 - y1) / 2, 0, 0, Math.PI * 2);
  } else if (s.pts.length === 1) {
    const [x, y] = P(s.pts[0]);
    ctx.arc(x, y, ctx.lineWidth / 2, 0, Math.PI * 2);
    ctx.fillStyle = s.color;
    ctx.fill();
    return;
  } else {
    const [x0, y0] = P(s.pts[0]);
    ctx.moveTo(x0, y0);
    if (s.tool === 'line') {
      const [x, y] = P(s.pts[s.pts.length - 1]);
      ctx.lineTo(x, y);
    } else {
      // Lissage : courbes passant par le milieu des segments.
      for (let i = 1; i < s.pts.length - 1; i++) {
        const [ax, ay] = P(s.pts[i]);
        const [bx, by] = P(s.pts[i + 1]);
        ctx.quadraticCurveTo(ax, ay, (ax + bx) / 2, (ay + by) / 2);
      }
      const [lx, ly] = P(s.pts[s.pts.length - 1]);
      ctx.lineTo(lx, ly);
    }
  }
  ctx.stroke();
}

/** Points d'un trait, pour la gomme (l'ellipse est échantillonnée). */
function samplePts(s: Stroke): [number, number][] {
  if (s.tool === 'ellipse' && s.pts.length === 2) {
    const [[x1, y1], [x2, y2]] = s.pts;
    const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2, rx = Math.abs(x2 - x1) / 2, ry = Math.abs(y2 - y1) / 2;
    return Array.from({ length: 48 }, (_, i) => [cx + rx * Math.cos((i / 48) * 2 * Math.PI), cy + ry * Math.sin((i / 48) * 2 * Math.PI)]);
  }
  if (s.tool === 'line' && s.pts.length >= 2) {
    const a = s.pts[0], b = s.pts[s.pts.length - 1];
    return Array.from({ length: 24 }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / 23, a[1] + ((b[1] - a[1]) * i) / 23]);
  }
  return s.pts;
}

export default function Trace() {
  useStudyTime();
  const { logExercise } = useProgress();
  const prefs0 = useRef(loadPrefs()).current;
  const [all, setAll] = useState<PoseRecord[]>([]);
  const [filter, setFilterState] = useState<PoseFilter>(loadFilter);
  const [mode, setMode] = useState(prefs0.mode);
  const [dur, setDur] = useState(prefs0.dur);
  const [rounds, setRounds] = useState(prefs0.rounds);
  const [color, setColor] = useState(prefs0.color);
  const [width, setWidth] = useState(prefs0.width);
  const [tool, setTool] = useState<Tool>('pen');
  const [photos, setPhotos] = useState<PosePhoto[]>([]);
  const [idx, setIdx] = useState(0);
  const [state, setState] = useState<'idle' | 'run' | 'done'>('idle');
  const [paused, setPaused] = useState(false);
  const [left, setLeft] = useState(0);
  const [fade, setFade] = useState(1);
  const [showInk, setShowInk] = useState(true);
  const [panel, setPanel] = useState<'' | 'color' | 'width'>('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [, setTick] = useState(0);
  const rerender = () => setTick((t) => t + 1);

  const pages = useRef<Map<number, Page>>(new Map());
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const rect = useRef({ x: 0, y: 0, w: 1, h: 1 });
  const current = useRef<Stroke | null>(null);
  const activePointer = useRef<number | null>(null);
  const end = useRef(0);
  const audio = useRef<AudioContext | null>(null);

  useEffect(() => {
    loadMyPoses().then(setAll);
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(PREF, JSON.stringify({ mode, dur, rounds, color, width }));
    } catch {
      /* stockage indisponible */
    }
  }, [mode, dur, rounds, color, width]);

  const setFilter = (f: PoseFilter) => {
    setFilterState(f);
    saveFilter(f);
  };

  const page = (i = idx): Page => {
    let p = pages.current.get(i);
    if (!p) {
      p = { strokes: [], undo: [], redo: [] };
      pages.current.set(i, p);
    }
    return p;
  };

  // ---------- Dessin ----------
  const redraw = useCallback(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d')!;
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, c.width, c.height);
    if (!showInk) return;
    const p = pages.current.get(idx);
    for (const s of p?.strokes || []) drawStroke(ctx, s, rect.current);
    if (current.current) drawStroke(ctx, current.current, rect.current);
  }, [idx, showInk]);

  const layout = useCallback(() => {
    const st = stageRef.current, c = canvasRef.current, img = imgRef.current;
    if (!st || !c) return;
    const W = st.clientWidth, H = st.clientHeight;
    const dpr = window.devicePixelRatio || 1;
    c.width = Math.round(W * dpr);
    c.height = Math.round(H * dpr);
    c.style.width = `${W}px`;
    c.style.height = `${H}px`;
    const nw = img?.naturalWidth || W, nh = img?.naturalHeight || H;
    const k = Math.min(W / nw, H / nh);
    rect.current = { w: nw * k, h: nh * k, x: (W - nw * k) / 2, y: (H - nh * k) / 2 };
    redraw();
  }, [redraw]);

  useLayoutEffect(() => {
    if (state !== 'run') return;
    layout();
    window.addEventListener('resize', layout);
    return () => window.removeEventListener('resize', layout);
  }, [state, idx, layout]);
  useEffect(() => redraw(), [redraw]);

  const toPhoto = (e: React.PointerEvent): [number, number] => {
    const b = canvasRef.current!.getBoundingClientRect();
    const r = rect.current;
    return [(e.clientX - b.left - r.x) / r.w, (e.clientY - b.top - r.y) / r.h];
  };

  const commit = (next: Stroke[]) => {
    const p = page();
    p.undo.push(p.strokes);
    if (p.undo.length > 100) p.undo.shift();
    p.redo = [];
    p.strokes = next;
  };

  const eraseAt = (pt: [number, number]) => {
    const p = page();
    const r = rect.current;
    const tol = 18 / r.w; // ~18 px autour du doigt
    const kept = p.strokes.filter((s) => !samplePts(s).some(([x, y]) => Math.hypot(x - pt[0], (y - pt[1]) * (r.h / r.w)) < tol + s.w / 2));
    if (kept.length !== p.strokes.length) {
      commit(kept);
      redraw();
      rerender();
    }
  };

  const onDown = (e: React.PointerEvent) => {
    if (activePointer.current !== null || !showInk) return;
    activePointer.current = e.pointerId;
    canvasRef.current?.setPointerCapture(e.pointerId);
    setPanel('');
    const pt = toPhoto(e);
    if (tool === 'eraser') return eraseAt(pt);
    current.current = { tool, color, w: width, pts: tool === 'pen' ? [pt] : [pt, pt] };
    redraw();
  };
  const onMove = (e: React.PointerEvent) => {
    if (e.pointerId !== activePointer.current) return;
    const pt = toPhoto(e);
    if (tool === 'eraser') return eraseAt(pt);
    const s = current.current;
    if (!s) return;
    if (s.tool === 'pen') {
      const evs = (e.nativeEvent as PointerEvent).getCoalescedEvents?.() || [];
      if (evs.length > 1) for (const ce of evs) s.pts.push(toPhoto(ce as unknown as React.PointerEvent));
      else s.pts.push(pt);
    } else s.pts[1] = pt;
    redraw();
  };
  const onUp = (e: React.PointerEvent) => {
    if (e.pointerId !== activePointer.current) return;
    activePointer.current = null;
    const s = current.current;
    current.current = null;
    if (s) {
      commit([...page().strokes, s]);
      rerender();
    }
    redraw();
  };

  const undo = () => {
    const p = page();
    const prev = p.undo.pop();
    if (!prev) return;
    p.redo.push(p.strokes);
    p.strokes = prev;
    redraw();
    rerender();
  };
  const redo = () => {
    const p = page();
    const n = p.redo.pop();
    if (!n) return;
    p.undo.push(p.strokes);
    p.strokes = n;
    redraw();
    rerender();
  };
  const clear = () => {
    if (!page().strokes.length) return;
    commit([]);
    redraw();
    rerender();
  };

  // ---------- Séance ----------
  const start = async () => {
    setError('');
    try {
      audio.current = audio.current || new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
      audio.current.resume();
    } catch {
      audio.current = null;
    }
    setLoading(true);
    try {
      const list = await fetchPoses(mode === 'chrono' ? rounds : 500, filter);
      if (!list.length) throw new Error(all.length ? 'Aucune photo ne correspond à ces critères : retire un filtre.' : 'Ajoute d’abord des photos dans le minuteur de croquis.');
      pages.current = new Map();
      setPhotos(list);
      setIdx(0);
      setFade(1);
      setShowInk(true);
      setPaused(false);
      if (mode === 'chrono') {
        end.current = Date.now() + dur * 1000;
        setLeft(dur);
      }
      setState('run');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Impossible de charger les photos.');
    } finally {
      setLoading(false);
    }
  };

  const finish = useCallback(() => {
    const n = [...pages.current.values()].filter((p) => p.strokes.length).length;
    if (n) logExercise('calque', `Dessin sur modèles : ${n} photo${n > 1 ? 's' : ''}`);
    setState('done');
  }, [logExercise]);

  const go = (d: number) => {
    const n = idx + d;
    if (n < 0) return;
    if (n >= photos.length) {
      if (mode === 'chrono') return finish();
      return;
    }
    setIdx(n);
    if (mode === 'chrono') {
      end.current = Date.now() + dur * 1000;
      setLeft(dur);
    }
  };

  useEffect(() => {
    if (state !== 'run' || mode !== 'chrono' || paused) return;
    const t = setInterval(() => {
      const l = Math.max(0, Math.ceil((end.current - Date.now()) / 1000));
      setLeft(l);
      if (l === 0) {
        navigator.vibrate?.(200);
        beep(audio.current, 990, 0.35);
        if (idx + 1 >= photos.length) finish();
        else {
          setIdx((i) => i + 1);
          end.current = Date.now() + dur * 1000;
          setLeft(dur);
        }
      }
    }, 250);
    return () => clearInterval(t);
  }, [state, mode, paused, idx, photos.length, dur, finish]);

  const togglePause = () => {
    if (paused) end.current = Date.now() + left * 1000;
    setPaused((p) => !p);
  };

  // Bloque le défilement derrière la séance.
  useEffect(() => {
    if (state !== 'run') return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [state]);

  useEffect(() => () => photos.forEach((p) => URL.revokeObjectURL(p.url)), [photos]);

  /** Image finale : photo + traits, à la taille de la photo. */
  const saveImage = async () => {
    const img = imgRef.current;
    if (!img) return;
    const c = document.createElement('canvas');
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const ctx = c.getContext('2d')!;
    ctx.globalAlpha = fade;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0);
    ctx.globalAlpha = 1;
    for (const s of page().strokes) drawStroke(ctx, s, { x: 0, y: 0, w: c.width, h: c.height });
    const blob = await new Promise<Blob | null>((res) => c.toBlob(res, 'image/jpeg', 0.9));
    if (!blob) return;
    const file = new File([blob], `draw-master-calque-${Date.now()}.jpg`, { type: 'image/jpeg' });
    try {
      if (navigator.canShare?.({ files: [file] })) return await navigator.share({ files: [file] });
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };

  // ---------- Écrans ----------
  if (state !== 'run')
    return (
      <div className="page">
        <PageHeader title="Dessiner sur les modèles" kicker="Exercice" back="/exercices">
          <p className="muted">
            Trace directement sur tes photos : ligne d’action, formes de construction (ovales, boîtes, cylindres), sens des muscles, axes des épaules et du bassin…
          </p>
        </PageHeader>
        {error && <div className="card notice error-notice">{error}</div>}
        {state === 'done' && <div className="card notice">Séance terminée. Bravo !</div>}

        <div className="form">
          <span className="label">Mode</span>
          <div className="chips">
            <button className={mode === 'continu' ? 'chip on' : 'chip'} onClick={() => setMode('continu')}>
              En continu
            </button>
            <button className={mode === 'chrono' ? 'chip on' : 'chip'} onClick={() => setMode('chrono')}>
              Chronométré
            </button>
          </div>
          {mode === 'continu' ? (
            <p className="tiny">Prends le temps qu’il te faut sur chaque photo, puis passe à la suivante.</p>
          ) : (
            <>
              <span className="label">Temps par photo</span>
              <div className="chips">
                {DURATIONS.map((d) => (
                  <button key={d} className={dur === d ? 'chip on' : 'chip'} onClick={() => setDur(d)}>
                    {label(d)}
                  </button>
                ))}
              </div>
              <label>
                Nombre de photos : {rounds}
                <input type="range" min={1} max={20} value={rounds} onChange={(e) => setRounds(+e.target.value)} />
              </label>
            </>
          )}
          {all.length > 0 && <PoseFilterCard all={all} filter={filter} setFilter={setFilter} />}
        </div>
        <button className="btn wide" onClick={start} disabled={loading}>
          {loading ? 'Chargement…' : '▶ Commencer'}
        </button>
        {all.length === 0 && <p className="tiny">Tes photos de modèles s’ajoutent depuis le minuteur de croquis.</p>}
      </div>
    );

  const p = page();
  const photo = photos[idx];
  const mm = Math.floor(left / 60);
  const ss = String(left % 60).padStart(2, '0');

  return (
    <div className="trace">
      <div className="trace-top">
        <button className="btn ghost small" onClick={finish}>
          ✕ Terminer
        </button>
        <span className="tiny">
          {idx + 1} / {photos.length}
        </span>
        {mode === 'chrono' ? (
          <button className={paused ? 'trace-clock paused' : 'trace-clock'} onClick={togglePause}>
            {paused ? '▶' : '❚❚'} {mm}:{ss}
          </button>
        ) : (
          <button className="btn ghost small" onClick={saveImage}>
            ⤓ Image
          </button>
        )}
      </div>
      {mode === 'chrono' && (
        <div className="trace-bar">
          <span style={{ width: `${Math.min(100, (left / dur) * 100)}%` }} />
        </div>
      )}

      <div className="trace-stage" ref={stageRef}>
        <img ref={imgRef} src={photo.url} alt="Modèle" style={{ opacity: fade }} onLoad={layout} draggable={false} />
        <canvas ref={canvasRef} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} />
        {paused && <div className="trace-paused">En pause</div>}
      </div>

      {panel === 'color' && (
        <div className="trace-panel">
          {COLORS.map((c) => (
            <button key={c} className={c === color ? 'swatch on' : 'swatch'} style={{ background: c }} onClick={() => (setColor(c), setPanel(''), tool === 'eraser' && setTool('pen'))} aria-label={c} />
          ))}
        </div>
      )}
      {panel === 'width' && (
        <div className="trace-panel">
          {WIDTHS.map((w) => (
            <button key={w.v} className={w.v === width ? 'chip on' : 'chip'} onClick={() => (setWidth(w.v), setPanel(''))}>
              {w.l}
            </button>
          ))}
          <label className="trace-fade">
            Photo {Math.round(fade * 100)} %
            <input type="range" min={0.1} max={1} step={0.05} value={fade} onChange={(e) => setFade(+e.target.value)} />
          </label>
          {mode === 'chrono' && (
            <button className="btn ghost small" onClick={saveImage}>
              ⤓ Enregistrer l’image
            </button>
          )}
        </div>
      )}

      <div className="trace-tools">
        <div className="trace-row">
          {(
            [
              ['pen', '✎', 'Crayon'],
              ['line', '╱', 'Ligne'],
              ['ellipse', '◯', 'Ovale'],
              ['eraser', '⌫', 'Gomme']
            ] as [Tool, string, string][]
          ).map(([t, i, l]) => (
            <button key={t} className={tool === t ? 'tbtn on' : 'tbtn'} onClick={() => setTool(t)}>
              <b>{i}</b>
              <span>{l}</span>
            </button>
          ))}
          <button className="tbtn" onClick={() => setPanel(panel === 'color' ? '' : 'color')}>
            <b>
              <i className="dot" style={{ background: color }} />
            </b>
            <span>Couleur</span>
          </button>
          <button className="tbtn" onClick={() => setPanel(panel === 'width' ? '' : 'width')}>
            <b>≡</b>
            <span>Réglages</span>
          </button>
        </div>
        <div className="trace-row">
          <button className="tbtn" onClick={undo} disabled={!p.undo.length}>
            <b>↶</b>
            <span>Annuler</span>
          </button>
          <button className="tbtn" onClick={redo} disabled={!p.redo.length}>
            <b>↷</b>
            <span>Rétablir</span>
          </button>
          <button className="tbtn" onClick={clear} disabled={!p.strokes.length}>
            <b>🗑</b>
            <span>Effacer</span>
          </button>
          <button className={showInk ? 'tbtn' : 'tbtn on'} onClick={() => setShowInk((v) => !v)}>
            <b>{showInk ? '◐' : '◑'}</b>
            <span>{showInk ? 'Masquer' : 'Afficher'}</span>
          </button>
          <button className="tbtn" onClick={() => go(-1)} disabled={idx === 0}>
            <b>‹</b>
            <span>Préc.</span>
          </button>
          <button className="tbtn" onClick={() => (idx + 1 >= photos.length ? finish() : go(1))}>
            <b>›</b>
            <span>{idx + 1 >= photos.length ? 'Fin' : 'Suiv.'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
