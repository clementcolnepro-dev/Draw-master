import { useEffect, useRef, useState } from 'react';

interface View {
  s: number;
  x: number;
  y: number;
}
const RESET: View = { s: 1, x: 0, y: 0 };

/** Zone dessinée de l'image (en fractions 0–1), mise en cache par adresse. */
type Box = { l: number; t: number; r: number; b: number };
const boxes = new Map<string, Box | null>();
function drawnBox(img: HTMLImageElement): Box | null {
  const cached = boxes.get(img.src);
  if (cached !== undefined) return cached;
  let box: Box | null = null;
  try {
    const W = 200;
    const H = Math.max(1, Math.round((W * img.naturalHeight) / img.naturalWidth));
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(img, 0, 0, W, H);
    const d = ctx.getImageData(0, 0, W, H).data;
    let l = W, t = H, r = -1, b = -1;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        if (0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2] < 215) {
          if (x < l) l = x;
          if (x > r) r = x;
          if (y < t) t = y;
          if (y > b) b = y;
        }
      }
    if (r > l && b > t) box = { l: l / W, t: t / H, r: (r + 1) / W, b: (b + 1) / H };
  } catch {
    /* image illisible : pas de cadrage */
  }
  boxes.set(img.src, box);
  return box;
}

/** Plein écran natif quand le navigateur le permet ; sur iPhone l'app installée est déjà sans barre de Safari. */
function enterFullscreen() {
  const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
  try {
    if (document.fullscreenElement) return;
    if (el.requestFullscreen) el.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
    else el.webkitRequestFullscreen?.();
  } catch {
    /* non pris en charge */
  }
}
function exitFullscreen() {
  const d = document as Document & { webkitExitFullscreen?: () => void; webkitFullscreenElement?: Element };
  try {
    if (d.fullscreenElement) d.exitFullscreen().catch(() => {});
    else if (d.webkitFullscreenElement) d.webkitExitFullscreen?.();
  } catch {
    /* rien */
  }
}

/**
 * Planche d'un dessin guidé en plein écran : glisser pour changer d'étape,
 * pincer ou toucher deux fois pour zoomer, toucher une fois pour afficher les commandes.
 * Chaque étape s'ouvre cadrée sur le dessin, sans les marges blanches.
 */
export function StepLightbox({
  images,
  step,
  onStep,
  onClose,
  caption,
  photo,
}: {
  images: string[];
  step: number;
  onStep: (i: number) => void;
  onClose: () => void;
  caption?: { title?: string; tip?: string };
  /** Photos : fond sombre, image entière sans recadrage automatique. */
  photo?: boolean;
}) {
  const n = images.length;
  const [v, setV] = useState<View>(RESET);
  const [hud, setHud] = useState(true);
  const stage = useRef<HTMLDivElement>(null);
  const pts = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ d: number; mx: number; my: number } | null>(null);
  const gesture = useRef({ x: 0, y: 0, moved: false, multi: false });
  const lastTap = useRef({ t: 0, x: 0, y: 0 });
  const tapTimer = useRef<ReturnType<typeof setTimeout>>();

  const img = useRef<HTMLImageElement>(null);
  const home = useRef<View>(RESET);
  const hudTimer = useRef<ReturnType<typeof setTimeout>>();

  /** Vue de départ : le dessin occupe tout l'écran (les marges blanches sont hors champ). */
  const frame = () => {
    const el = img.current;
    const st = stage.current;
    if (!el || !st || !el.naturalWidth) return;
    const box = photo ? null : drawnBox(el);
    const { width: w, height: h } = st.getBoundingClientRect();
    let view = RESET;
    if (box) {
      const c = Math.min(w / el.naturalWidth, h / el.naturalHeight);
      const ox = (w - el.naturalWidth * c) / 2;
      const oy = (h - el.naturalHeight * c) / 2;
      const bx = ox + box.l * el.naturalWidth * c;
      const by = oy + box.t * el.naturalHeight * c;
      const bw = (box.r - box.l) * el.naturalWidth * c;
      const bh = (box.b - box.t) * el.naturalHeight * c;
      const s = Math.min(6, (w * 0.84) / bw, (h * 0.82) / bh);
      if (s > 1.05) view = fit({ s, x: w / 2 - (bx + bw / 2) * s, y: h / 2 - (by + bh / 2) * s });
    }
    home.current = view;
    setV(view);
  };

  // Chaque étape s'ouvre cadrée sur le dessin.
  useEffect(() => {
    home.current = RESET;
    setV(RESET);
    if (img.current?.complete) frame();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  // Les commandes se masquent seules pour laisser toute la place à la planche.
  const showHud = () => {
    setHud(true);
    clearTimeout(hudTimer.current);
    hudTimer.current = setTimeout(() => setHud(false), 3000);
  };
  useEffect(() => {
    showHud();
    window.addEventListener('resize', frame);
    return () => {
      clearTimeout(hudTimer.current);
      window.removeEventListener('resize', frame);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    enterFullscreen();
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
      clearTimeout(tapTimer.current);
      exitFullscreen();
    };
  }, []);

  // Ordinateur : flèches et Échap.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') onStep(Math.min(n - 1, step + 1));
      else if (e.key === 'ArrowLeft') onStep(Math.max(0, step - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [step, n, onStep, onClose]);

  const size = () => {
    const r = stage.current!.getBoundingClientRect();
    return { w: r.width, h: r.height, left: r.left, top: r.top };
  };
  /** Empêche l'image de sortir du cadre quand elle est zoomée. */
  const fit = (o: View): View => {
    if (o.s <= 1.02) return RESET;
    const { w, h } = size();
    return { s: o.s, x: Math.min(0, Math.max(w - w * o.s, o.x)), y: Math.min(0, Math.max(h - h * o.s, o.y)) };
  };
  const local = (e: { clientX: number; clientY: number }) => {
    const { left, top } = size();
    return { x: e.clientX - left, y: e.clientY - top };
  };

  const onDown = (e: React.PointerEvent) => {
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    const p = local(e);
    pts.current.set(e.pointerId, p);
    pinch.current = null;
    if (pts.current.size === 1) gesture.current = { x: p.x, y: p.y, moved: false, multi: false };
    else gesture.current.multi = true;
  };

  const onMove = (e: React.PointerEvent) => {
    const prev = pts.current.get(e.pointerId);
    if (!prev) return;
    const cur = local(e);
    pts.current.set(e.pointerId, cur);
    const g = gesture.current;
    if (Math.hypot(cur.x - g.x, cur.y - g.y) > 10) g.moved = true;
    const all = [...pts.current.values()];
    if (all.length >= 2) {
      const [a, b] = all;
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      const last = pinch.current;
      if (last) {
        const f = d / last.d;
        setV((o) => {
          const s = Math.max(1, Math.min(6, o.s * f));
          const k = s / o.s;
          return fit({ s, x: mx - (mx - o.x) * k + mx - last.mx, y: my - (my - o.y) * k + my - last.my });
        });
      }
      pinch.current = { d, mx, my };
    } else if (v.s > 1 && Math.abs(v.s - home.current.s) >= 0.05) {
      setV((o) => fit({ ...o, x: o.x + cur.x - prev.x, y: o.y + cur.y - prev.y }));
    }
  };

  const onUp = (e: React.PointerEvent) => {
    const p = pts.current.get(e.pointerId);
    pts.current.delete(e.pointerId);
    pinch.current = null;
    if (pts.current.size > 0 || !p) return;
    const g = gesture.current;
    if (g.multi) return;
    const dx = p.x - g.x;
    const dy = p.y - g.y;
    // Glisser horizontal (sans zoom) : étape suivante / précédente.
    if (Math.abs(v.s - home.current.s) < 0.05 && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      onStep(Math.max(0, Math.min(n - 1, step + (dx < 0 ? 1 : -1))));
      return;
    }
    if (g.moved) return;
    const now = Date.now();
    const lt = lastTap.current;
    if (now - lt.t < 300 && Math.hypot(p.x - lt.x, p.y - lt.y) < 40) {
      clearTimeout(tapTimer.current);
      lastTap.current = { t: 0, x: 0, y: 0 };
      // Double toucher : zoom ×2,5 à cet endroit, ou retour au cadrage de départ.
      setV((o) => {
        const h = home.current;
        if (Math.abs(o.s - h.s) > 0.05) return h;
        const s = Math.min(6, o.s * 2.5);
        const k = s / o.s;
        return fit({ s, x: p.x - (p.x - o.x) * k, y: p.y - (p.y - o.y) * k });
      });
      return;
    }
    lastTap.current = { t: now, x: p.x, y: p.y };
    clearTimeout(tapTimer.current);
    tapTimer.current = setTimeout(() => (hud ? (clearTimeout(hudTimer.current), setHud(false)) : showHud()), 300);
  };

  const onCancel = (e: React.PointerEvent) => {
    pts.current.delete(e.pointerId);
    pinch.current = null;
  };

  return (
    <div className={`lb${photo ? ' lb-photo' : ''}${hud ? '' : ' hud-off'}`} role="dialog" aria-modal="true" aria-label="Planche en plein écran">
      <div
        ref={stage}
        className="lb-stage"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onCancel}
        onWheel={(e) => {
          const p = local(e);
          const f = e.deltaY < 0 ? 1.15 : 1 / 1.15;
          setV((o) => {
            const s = Math.max(1, Math.min(6, o.s * f));
            const k = s / o.s;
            return fit({ s, x: p.x - (p.x - o.x) * k, y: p.y - (p.y - o.y) * k });
          });
        }}
      >
        <div className="lb-zoom" style={{ transform: `translate(${v.x}px, ${v.y}px) scale(${v.s})` }}>
          <img ref={img} src={images[step]} alt={`Étape ${step + 1}`} draggable={false} onLoad={frame} />
        </div>
      </div>

      <div className="lb-hud top">
        <span className="lb-count">
          {step + 1} / {n}
        </span>
        <button className="lb-close" onClick={onClose} aria-label="Fermer le plein écran">
          ✕
        </button>
      </div>

      <div className="lb-hud bottom">
        {caption?.title && (
          <p className="lb-caption">
            <b>{caption.title}</b>
            {caption.tip && <span> — {caption.tip}</span>}
          </p>
        )}
        <div className="lb-nav">
          <button className="btn ghost" disabled={step === 0} onClick={() => onStep(step - 1)} aria-label="Étape précédente">
            ←
          </button>
          <button className="btn" disabled={step === n - 1} onClick={() => onStep(step + 1)} aria-label="Étape suivante">
            →
          </button>
        </div>
      </div>
    </div>
  );
}
