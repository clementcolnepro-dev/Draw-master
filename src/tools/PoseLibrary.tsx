import { useEffect, useMemo, useState } from 'react';
import {
  AGES,
  CLOTHES,
  POSITIONS,
  SEX,
  cleanTags,
  isAdultOnly,
  isMinor,
  loadMyPoses,
  saveMyPoses,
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
const short = (r: PoseTags) =>
  [
    r.sex && SEX.find((x) => x.v === r.sex)?.l[0],
    r.age && (r.age === 'enfant' ? 'Enf.' : r.age === 'ado' ? 'Ado' : r.age),
    r.clothes && CLOTHES.find((x) => x.v === r.clothes)?.l,
    r.position && POSITIONS.find((x) => x.v === r.position)?.l
  ]
    .filter(Boolean)
    .join(' · ');

function Thumb({ r, on, onClick }: { r: PoseRecord; on: boolean; onClick: () => void }) {
  const url = useMemo(() => URL.createObjectURL(r.image), [r.image]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  const tags = short(r);
  return (
    <button type="button" className={on ? 'pl-thumb on' : 'pl-thumb'} onClick={onClick}>
      <img src={url} alt="" loading="lazy" />
      {on && <span className="pl-check">✓</span>}
      <span className={tags ? 'pl-tags' : 'pl-tags none'}>{tags || 'Non classée'}</span>
    </button>
  );
}

/** Classement des photos de modèles : sélectionner une ou plusieurs photos, puis leur donner des étiquettes. */
export default function PoseLibrary({ initialSelection, onClose }: { initialSelection?: string[]; onClose: (count: number) => void }) {
  const [list, setList] = useState<PoseRecord[]>([]);
  const [sel, setSel] = useState<string[]>(initialSelection || []);
  const [onlyUntagged, setOnlyUntagged] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadMyPoses().then(setList);
  }, []);

  const shown = onlyUntagged ? list.filter((r) => !r.sex && !r.age && !r.clothes && !r.position) : list;
  const selected = list.filter((r) => sel.includes(r.id));
  // Valeur commune aux photos sélectionnées (sinon rien d'allumé).
  const common = <K extends keyof PoseTags>(k: K) => {
    const vals = new Set(selected.map((r) => r[k]));
    return vals.size === 1 ? ([...vals][0] as PoseTags[K]) : undefined;
  };
  const cur: PoseTags = { sex: common('sex'), age: common('age'), clothes: common('clothes'), position: common('position') };

  const apply = async (patch: PoseTags) => {
    if (!sel.length) return;
    setSaving(true);
    const next = list.map((r) => {
      if (!sel.includes(r.id)) return r;
      const t = { ...r, ...patch };
      for (const k of Object.keys(patch) as (keyof PoseTags)[]) if (patch[k] === undefined) delete t[k];
      return { ...t, ...cleanTags(t) } as PoseRecord;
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
  const anyMinor = selected.some((r) => isMinor(r.age));
  const anyAdultOnly = selected.some((r) => isAdultOnly(r.clothes));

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
        <button className={onlyUntagged ? 'chip on' : 'chip'} onClick={() => setOnlyUntagged((v) => !v)}>
          Non classées seulement
        </button>
      </div>

      {sel.length > 0 && (
        <div className="pl-editor">
          <ChipGroup label="Sexe" options={SEX} value={cur.sex ? [cur.sex] : []} onChange={(v) => apply({ sex: one(v) })} />
          <ChipGroup
            label="Âge"
            options={AGES}
            value={cur.age ? [cur.age] : []}
            onChange={(v) => apply({ age: one(v) })}
            disabled={(a) => anyAdultOnly && isMinor(a)}
          />
          <ChipGroup
            label="Tenue"
            options={CLOTHES}
            value={cur.clothes ? [cur.clothes] : []}
            onChange={(v) => apply({ clothes: one(v) })}
            disabled={(c) => anyMinor && isAdultOnly(c)}
          />
          <ChipGroup label="Position" options={POSITIONS} value={cur.position ? [cur.position] : []} onChange={(v) => apply({ position: one(v) })} />
          <div className="row between">
            <span className="tiny">{saving ? 'Enregistrement…' : `${sel.length} photo${sel.length > 1 ? 's' : ''} sélectionnée${sel.length > 1 ? 's' : ''}`}</span>
            <button className="btn danger small" onClick={remove}>
              Supprimer
            </button>
          </div>
        </div>
      )}

      <div className="pl-grid">
        {shown.map((r) => (
          <Thumb key={r.id} r={r} on={sel.includes(r.id)} onClick={() => toggle(r.id)} />
        ))}
      </div>
      {!shown.length && <p className="tiny">Aucune photo.</p>}
    </div>
  );
}
