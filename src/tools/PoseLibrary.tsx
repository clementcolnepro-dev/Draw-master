import { useEffect, useMemo, useState } from 'react';
import {
  AGES,
  BODIES,
  FRAMES,
  KINDS,
  CLOTHES,
  POSITIONS,
  SEX,
  SKINS,
  cleanTags,
  isAdultOnly,
  isMinor,
  isAdultOnlyPiece,
  loadMyPoses,
  piecesFor,
  saveMyPoses,
  type Position,
  type PoseRecord,
  type PoseTags
} from '../lib/poses';

/** Groupe de pastilles. multi = plusieurs choix possibles ; sinon un seul, re-toucher le retire. */
export function ChipGroup<T extends string>({
  label,
  options,
  value,
  onChange,
  disabled
}: {
  label: string;
  options: { v: T; l: string }[];
  value: T[];
  onChange: (v: T[]) => void;
  disabled?: (v: T) => boolean;
}) {
  return (
    <div>
      <span className="label">{label}</span>
      <div className="chips">
        {options.map((o) => {
          const on = value.includes(o.v);
          return (
            <button
              key={o.v}
              type="button"
              className={on ? 'chip on' : 'chip'}
              disabled={!on && disabled?.(o.v)}
              onClick={() => onChange(on ? value.filter((x) => x !== o.v) : [...value, o.v])}
            >
              {o.l}
            </button>
          );
        })}
      </div>
    </div>
  );
}

const one = <T,>(v: T[]): T | undefined => v[v.length - 1];

/** Aucune étiquette. */
const isUntagged = (r: PoseTags) => !r.kind && !r.frame && !r.sex && !r.age && !r.body && !r.skin && !r.clothes && !r.pieces?.length && !r.positions?.length;
/** Il manque au moins une étiquette utile (pour un dessin : cadrage, sexe, position). */
export const isIncomplete = (r: PoseTags) =>
  r.kind === 'dessin' ? !r.frame || !r.sex || !r.positions?.length : !r.frame || !r.sex || !r.age || !r.body || !r.skin || !r.clothes || !r.positions?.length;
const TAG_KEYS: (keyof PoseTags)[] = ['kind', 'plus18', 'frame', 'sex', 'age', 'body', 'skin', 'clothes', 'pieces', 'positions'];
const tagsOf = (r: PoseTags): PoseTags => Object.fromEntries(TAG_KEYS.filter((k) => r[k] !== undefined).map((k) => [k, r[k]])) as PoseTags;
type View = 'all' | 'untagged' | 'incomplete';
const short = (r: PoseTags) =>
  [
    r.kind === 'dessin' && 'Dessin',
    r.plus18 && '+18',
    r.frame === 'visage' && 'Visage',
    r.sex && SEX.find((x) => x.v === r.sex)?.l[0],
    r.age && (r.age === 'enfant' ? 'Enf.' : r.age === 'ado' ? 'Ado' : r.age),
    r.body && BODIES.find((x) => x.v === r.body)?.l,
    r.skin && 'Peau ' + SKINS.find((x) => x.v === r.skin)?.l.toLowerCase(),
    r.clothes && CLOTHES.find((x) => x.v === r.clothes)?.l.replace(/ \(.*\)| \/.*$/, ''),
    r.pieces?.length && piecesFor([r.clothes]).filter((p) => r.pieces!.includes(p.v)).map((p) => p.l).join(', '),
    r.positions?.length && POSITIONS.filter((x) => r.positions!.includes(x.v)).map((x) => x.l).join(', ')
  ]
    .filter(Boolean)
    .join(' · ');

function Thumb({ r, on, onClick }: { r: PoseRecord; on: boolean; onClick: () => void }) {
  const url = useMemo(() => URL.createObjectURL(r.image), [r.image]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  const tags = short(r);
  const [bad, setBad] = useState(false);
  return (
    <button type="button" className={on ? 'pl-thumb on' : 'pl-thumb'} onClick={onClick}>
      {bad ? <span className="pl-bad">Illisible</span> : <img src={url} alt="" loading="lazy" onError={() => setBad(true)} />}
      {on && <span className="pl-check">✓</span>}
      <span className={tags ? 'pl-tags' : 'pl-tags none'}>{tags || 'Non classée'}</span>
    </button>
  );
}

/** Classement des photos de modèles : sélectionner une ou plusieurs photos, puis leur donner des étiquettes. */
export default function PoseLibrary({ initialSelection, onClose }: { initialSelection?: string[]; onClose: (count: number) => void }) {
  const [list, setList] = useState<PoseRecord[]>([]);
  const [sel, setSel] = useState<string[]>(initialSelection || []);
  const [view, setView] = useState<View>('all');
  const [quick, setQuick] = useState<string[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    loadMyPoses().then(setList);
  }, []);

  const shown = view === 'untagged' ? list.filter(isUntagged) : view === 'incomplete' ? list.filter(isIncomplete) : list;
  const nIncomplete = list.filter(isIncomplete).length;
  const selected = list.filter((r) => sel.includes(r.id));
  // Valeur commune aux photos sélectionnées (sinon rien d'allumé).
  const common = <K extends keyof PoseTags>(k: K) => {
    const vals = new Set(selected.map((r) => r[k]));
    return vals.size === 1 ? ([...vals][0] as PoseTags[K]) : undefined;
  };
  const cur: PoseTags = { frame: common('frame'), sex: common('sex'), age: common('age'), body: common('body'), skin: common('skin'), clothes: common('clothes') };
  // Pièces : allumées si toutes les photos sélectionnées les ont.
  // Listes (vêtements, positions) : allumées si toutes les photos sélectionnées les ont.
  const commonList = (k: 'pieces' | 'positions'): string[] =>
    selected.length ? ((selected[0][k] || []) as string[]).filter((p) => selected.every((r) => (r[k] as string[] | undefined)?.includes(p))) : [];
  const curPieces = commonList('pieces');
  const curPositions = commonList('positions') as Position[];
  const setPieces = (v: string[]) => setMulti('pieces', curPieces, v);
  const setPositions = (v: Position[]) => setMulti('positions', curPositions, v);
  const setMulti = async (k: 'pieces' | 'positions', cur: string[], v: string[]) => {
    const added = v.filter((p) => !cur.includes(p));
    const removed = cur.filter((p) => !v.includes(p));
    setSaving(true);
    const next = list.map((r) => {
      if (!sel.includes(r.id)) return r;
      const vals = [...new Set([...((r[k] || []) as string[]).filter((p) => !removed.includes(p)), ...added])];
      return { ...cleanTags({ ...r, [k]: vals }), id: r.id, image: r.image } as PoseRecord;
    });
    setList(next);
    await saveMyPoses(next);
    setSaving(false);
  };

  const apply = (patch: PoseTags) => applyTo(sel, patch);
  const applyTo = async (ids: string[], patch: PoseTags) => {
    if (!ids.length) return;
    setSaving(true);
    const next = list.map((r) => {
      if (!ids.includes(r.id)) return r;
      const t = { ...r, ...patch };
      for (const k of Object.keys(patch) as (keyof PoseTags)[]) if (patch[k] === undefined) delete t[k];
      return { ...cleanTags(t), id: r.id, image: r.image } as PoseRecord;
    });
    setList(next);
    await saveMyPoses(next);
    setSaving(false);
  };

  const remove = async () => {
    if (!sel.length || !window.confirm(`Supprimer ${sel.length} photo${sel.length > 1 ? 's' : ''} ?`)) return;
    const next = list.filter((r) => !sel.includes(r.id));
    setList(next);
    setSel([]);
    await saveMyPoses(next);
  };

  const toggle = (id: string) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const kindValue = !selected.length ? [] : selected.every((r) => r.kind === 'dessin') ? ['dessin' as const] : selected.every((r) => r.kind !== 'dessin') ? ['photo' as const] : [];
  const anyMinor = selected.some((r) => isMinor(r.age));
  const allPlus18 = selected.length > 0 && selected.every((r) => r.plus18);
  const anyAdultOnly = selected.some((r) => r.plus18 || isAdultOnly(r.clothes) || (r.pieces || []).some(isAdultOnlyPiece));

  return (
    <div className="card pose-lib">
      <div className="row between">
        <b>Classer mes photos</b>
        <button className="btn small" onClick={() => onClose(list.length)}>
          Terminé
        </button>
      </div>
      <p className="tiny">Touche des photos pour les sélectionner, puis choisis leurs étiquettes. Rien n’est obligatoire.</p>
      <div className="row wrap">
        <button className="chip" onClick={() => setSel(shown.map((r) => r.id))}>
          Tout sélectionner
        </button>
        {sel.length > 0 && (
          <button className="chip" onClick={() => setSel([])}>
            Désélectionner ({sel.length})
          </button>
        )}
        <button className={view === 'untagged' ? 'chip on' : 'chip'} onClick={() => setView(view === 'untagged' ? 'all' : 'untagged')}>
          Non classées
        </button>
        <button className={view === 'incomplete' ? 'chip on' : 'chip'} onClick={() => setView(view === 'incomplete' ? 'all' : 'incomplete')}>
          À compléter ({nIncomplete})
        </button>
      </div>
      {shown.length > 0 && (
        <button
          className="btn small qt-start"
          onClick={() => {
            // Classement rapide : les photos sélectionnées, sinon celles affichées.
            const ids = sel.length ? shown.filter((r) => sel.includes(r.id)).map((r) => r.id) : shown.map((r) => r.id);
            setSel([]);
            setOpen(false);
            setQuick(ids);
          }}
        >
          ⚡ Classement rapide ({sel.length || shown.length})
        </button>
      )}
      {quick && (
        <QuickTagger
          records={quick.map((id) => list.find((r) => r.id === id)).filter((r): r is PoseRecord => !!r)}
          saving={saving}
          onApply={(id, patch) => applyTo([id], patch)}
          onDelete={async (id) => {
            const next = list.filter((r) => r.id !== id);
            setList(next);
            await saveMyPoses(next);
          }}
          onClose={() => setQuick(null)}
        />
      )}

      {sel.length > 0 && (
        <div className={open ? 'pl-sheet open' : 'pl-sheet'}>
          <div className="pl-bar">
            <span className="tiny">{saving ? 'Enregistrement…' : `${sel.length} photo${sel.length > 1 ? 's' : ''} sélectionnée${sel.length > 1 ? 's' : ''}`}</span>
            <div className="row">
              <button className="btn small" onClick={() => setOpen((v) => !v)}>
                {open ? 'Masquer ▾' : 'Classer ▴'}
              </button>
              <button className="btn danger small" onClick={remove}>
                Supprimer
              </button>
            </div>
          </div>
          {open && (
            <div className="pl-editor">
              <ChipGroup label="Type" options={KINDS} value={kindValue} onChange={(v) => apply({ kind: one(v) === 'dessin' ? 'dessin' : undefined })} />
              <ChipGroup
                label="Contenu"
                options={[{ v: 'plus18', l: '+18 (osé)' }]}
                value={allPlus18 ? ['plus18'] : []}
                onChange={(v) => apply({ plus18: v.length ? true : undefined })}
                disabled={() => anyMinor}
              />
              <ChipGroup label="Cadrage" options={FRAMES} value={cur.frame ? [cur.frame] : []} onChange={(v) => apply({ frame: one(v) })} />
              <ChipGroup label="Sexe" options={SEX} value={cur.sex ? [cur.sex] : []} onChange={(v) => apply({ sex: one(v) })} />
              <ChipGroup
                label="Âge"
                options={AGES}
                value={cur.age ? [cur.age] : []}
                onChange={(v) => apply({ age: one(v) })}
                disabled={(a) => anyAdultOnly && isMinor(a)}
              />
              <ChipGroup label="Corpulence" options={BODIES} value={cur.body ? [cur.body] : []} onChange={(v) => apply({ body: one(v) })} />
              <ChipGroup label="Couleur de peau" options={SKINS} value={cur.skin ? [cur.skin] : []} onChange={(v) => apply({ skin: one(v) })} />
              <ChipGroup
                label="Niveau de tenue"
                options={CLOTHES}
                value={cur.clothes ? [cur.clothes] : []}
                onChange={(v) => apply({ clothes: one(v) })}
                disabled={(c) => anyMinor && isAdultOnly(c)}
              />
              {cur.clothes && piecesFor([cur.clothes]).length > 0 && (
                <ChipGroup
                  label="Vêtements (plusieurs possibles)"
                  options={piecesFor([cur.clothes])}
                  value={curPieces}
                  onChange={setPieces}
                  disabled={(p) => anyMinor && isAdultOnlyPiece(p)}
                />
              )}
              <ChipGroup label="Position (plusieurs possibles)" options={POSITIONS} value={curPositions} onChange={setPositions} />
            </div>
          )}
        </div>
      )}

      <div className={sel.length ? (open ? 'pl-grid pad-open' : 'pl-grid pad') : 'pl-grid'}>
        {shown.map((r) => (
          <Thumb key={r.id} r={r} on={sel.includes(r.id)} onClick={() => toggle(r.id)} />
        ))}
      </div>
      {!shown.length && <p className="tiny">Aucune photo.</p>}
    </div>
  );
}

/** Classement photo par photo : la photo en grand, les étiquettes en dessous, puis « Suivante ». */
function QuickTagger({
  records,
  saving,
  onApply,
  onDelete,
  onClose
}: {
  records: PoseRecord[];
  saving: boolean;
  onApply: (id: string, patch: PoseTags) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onClose: () => void;
}) {
  const [i, setI] = useState(0);
  const [bad, setBad] = useState<string | null>(null);
  const [last, setLast] = useState<PoseTags | null>(null);
  const r = records[Math.min(i, records.length - 1)];
  const url = useMemo(() => (r ? URL.createObjectURL(r.image) : ''), [r?.image]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  if (!r) return null;

  const minor = isMinor(r.age);
  const adultOnly = !!r.plus18 || isAdultOnly(r.clothes) || (r.pieces || []).some(isAdultOnlyPiece);
  const set = (patch: PoseTags) => onApply(r.id, patch);
  const go = (d: number) => {
    if (d > 0 && !isUntagged(r)) setLast(tagsOf(r));
    const n = i + d;
    if (n >= records.length) onClose();
    else setI(Math.max(0, n));
  };
  const copyLast = async () => {
    if (!last) return;
    const clear = Object.fromEntries(TAG_KEYS.map((k) => [k, undefined])) as PoseTags;
    await set({ ...clear, ...last });
  };
  const pieces = r.clothes ? piecesFor([r.clothes]) : [];

  return (
    <div className="qt">
      <div className="qt-top">
        <button className="btn ghost small" onClick={onClose}>
          ✕ Fermer
        </button>
        <span className="tiny">
          {saving ? 'Enregistrement…' : `${i + 1} / ${records.length}`}
        </span>
      </div>
      <div className="qt-photo">
        {bad === r.id ? (
          <div className="qt-bad">
            <p>Cette photo est illisible (fichier abîmé).</p>
            <button
              className="btn danger small"
              onClick={async () => {
                if (!window.confirm('Supprimer cette photo illisible ?')) return;
                await onDelete(r.id);
                if (i >= records.length - 1) setI(Math.max(0, i - 1));
              }}
            >
              Supprimer cette photo
            </button>
          </div>
        ) : (
          <img key={url} src={url} alt="" onError={() => setBad(r.id)} />
        )}
      </div>
      <div className="qt-tags" key={r.id}>
        <ChipGroup label="Type" options={KINDS} value={[r.kind === 'dessin' ? 'dessin' : 'photo']} onChange={(v) => set({ kind: one(v) === 'dessin' ? 'dessin' : undefined })} />
        <ChipGroup label="Cadrage" options={FRAMES} value={r.frame ? [r.frame] : []} onChange={(v) => set({ frame: one(v) })} />
        <ChipGroup label="Sexe" options={SEX} value={r.sex ? [r.sex] : []} onChange={(v) => set({ sex: one(v) })} />
        <ChipGroup label="Âge" options={AGES} value={r.age ? [r.age] : []} onChange={(v) => set({ age: one(v) })} disabled={(a) => adultOnly && isMinor(a)} />
        <ChipGroup label="Corpulence" options={BODIES} value={r.body ? [r.body] : []} onChange={(v) => set({ body: one(v) })} />
        <ChipGroup label="Couleur de peau" options={SKINS} value={r.skin ? [r.skin] : []} onChange={(v) => set({ skin: one(v) })} />
        <ChipGroup label="Niveau de tenue" options={CLOTHES} value={r.clothes ? [r.clothes] : []} onChange={(v) => set({ clothes: one(v) })} disabled={(c) => minor && isAdultOnly(c)} />
        {pieces.length > 0 && (
          <ChipGroup label="Vêtements" options={pieces} value={r.pieces || []} onChange={(v) => set({ pieces: v })} disabled={(p) => minor && isAdultOnlyPiece(p)} />
        )}
        <ChipGroup label="Position (plusieurs possibles)" options={POSITIONS} value={r.positions || []} onChange={(v) => set({ positions: v })} />
        <ChipGroup
          label="Contenu"
          options={[{ v: 'plus18', l: '+18 (osé)' }]}
          value={r.plus18 ? ['plus18'] : []}
          onChange={(v) => set({ plus18: v.length ? true : undefined })}
          disabled={() => minor}
        />
      </div>
      <div className="qt-nav">
        <button className="btn ghost small" onClick={() => go(-1)} disabled={i === 0}>
          ←
        </button>
        <button className="btn ghost small" onClick={copyLast} disabled={!last}>
          ↺ Comme avant
        </button>
        <button className="btn small" onClick={() => go(1)}>
          {i + 1 < records.length ? 'Suivante →' : 'Terminer ✓'}
        </button>
      </div>
    </div>
  );
}
