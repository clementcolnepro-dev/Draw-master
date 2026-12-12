import { useEffect, useMemo, useRef, useState } from 'react';
import { PageHeader } from '../components/ui';
import { StepLightbox } from '../components/StepLightbox';
import PoseLibrary, { ChipGroup } from '../tools/PoseLibrary';
import {
  FRAMES,
  KINDS,
  POSITIONS,
  SEX,
  addMyPoses,
  emptyFilter,
  loadMyPoses,
  matches,
  shrinkPhoto,
  type PoseFilter,
  type PoseRecord
} from '../lib/poses';

const FILTER_KEY = 'dm-mes-photos-filtre';
function loadFilter(): PoseFilter {
  try {
    return { ...emptyFilter(), ...JSON.parse(localStorage.getItem(FILTER_KEY) || '{}') };
  } catch {
    return emptyFilter();
  }
}

/** Toutes les photos et tous les dessins de l'utilisateur, à parcourir librement pour s'exercer. */
export default function MyPhotos() {
  const [list, setList] = useState<PoseRecord[]>([]);
  const [filter, setFilterState] = useState<PoseFilter>(loadFilter);
  const [library, setLibrary] = useState<string[] | null>(null);
  const [full, setFull] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const refresh = () => loadMyPoses().then(setList);
  useEffect(() => {
    refresh();
  }, []);

  const setFilter = (f: PoseFilter) => {
    setFilterState(f);
    try {
      localStorage.setItem(FILTER_KEY, JSON.stringify(f));
    } catch {
      /* stockage indisponible */
    }
  };

  const shown = useMemo(() => list.filter((r) => matches(r, filter)), [list, filter]);
  const urls = useMemo(() => shown.map((r) => URL.createObjectURL(r.image)), [shown]);
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls]);
  const filtered = filter.kind.length + filter.frame.length + filter.sex.length + filter.position.length > 0;

  const addPhotos = async (files: File[]) => {
    if (!files.length) return;
    setAdding(true);
    try {
      const imgs: Blob[] = [];
      for (const f of files) if (f.type.startsWith('image/')) imgs.push(await shrinkPhoto(f));
      // Si seuls les dessins sont affichés, les images ajoutées sont classées en dessins.
      const onlyDrawings = filter.kind.length === 1 && filter.kind[0] === 'dessin';
      const added = await addMyPoses(imgs, onlyDrawings ? { kind: 'dessin' } : {});
      await refresh();
      if (added.length) setLibrary(added.map((r) => r.id));
    } finally {
      setAdding(false);
    }
  };

  const nPhotos = list.filter((r) => r.kind !== 'dessin').length;
  const nDrawings = list.length - nPhotos;

  return (
    <div className="page">
      <PageHeader title="Mes photos et dessins" kicker="Exercices" back="/exercices">
        <p className="muted">
          {nPhotos} photo{nPhotos > 1 ? 's' : ''} · {nDrawings} dessin{nDrawings > 1 ? 's' : ''}. Touche une image pour l’ouvrir en grand et la recopier.
        </p>
      </PageHeader>

      <div className="row wrap">
        <button className="btn small" onClick={() => fileInput.current?.click()} disabled={adding}>
          {adding ? 'Ajout en cours…' : '＋ Ajouter'}
        </button>
        {list.length > 0 && (
          <button className="btn ghost small" onClick={() => setLibrary(library ? null : [])}>
            {library ? 'Fermer le classement' : 'Classer'}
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

      {library ? (
        <PoseLibrary
          initialSelection={library}
          onClose={() => {
            setLibrary(null);
            refresh();
          }}
        />
      ) : (
        <>
          {list.length > 0 && (
            <div className="card pose-filter">
              <div className="row between">
                <b>Afficher</b>
                {filtered && (
                  <button className="chip" onClick={() => setFilter(emptyFilter())}>
                    Tout afficher
                  </button>
                )}
              </div>
              <ChipGroup label="Type" options={KINDS} value={filter.kind} onChange={(kind) => setFilter({ ...filter, kind })} />
              <ChipGroup label="Cadrage" options={FRAMES} value={filter.frame} onChange={(frame) => setFilter({ ...filter, frame })} />
              <ChipGroup label="Sexe" options={SEX} value={filter.sex} onChange={(sex) => setFilter({ ...filter, sex })} />
              <ChipGroup label="Position" options={POSITIONS} value={filter.position} onChange={(position) => setFilter({ ...filter, position })} />
            </div>
          )}

          <div className="pl-grid">
            {shown.map((r, i) => (
              <button key={r.id} type="button" className="mp-thumb" onClick={() => setFull(i)}>
                <img src={urls[i]} alt="" loading="lazy" />
                {r.kind === 'dessin' && <span className="mp-badge">Dessin</span>}
              </button>
            ))}
          </div>
          {!shown.length && (
            <p className="tiny">{list.length ? 'Aucune image ne correspond à ces critères.' : 'Aucune image pour l’instant : ajoute tes photos de modèles ou des dessins à recopier.'}</p>
          )}
        </>
      )}

      {full !== null && urls[full] && <StepLightbox images={urls} step={full} onStep={setFull} onClose={() => setFull(null)} photo />}
    </div>
  );
}
