import {
  AGES,
  BODIES,
  CLOTHES,
  FRAMES,
  KINDS,
  POSITIONS,
  RATINGS,
  SEX,
  SKINS,
  emptyFilter,
  isAdultOnly,
  isAdultOnlyPiece,
  isMinor,
  matches,
  piecesFor,
  type PoseFilter,
  type PoseRecord
} from '../lib/poses';
import { ChipGroup } from './PoseLibrary';

/** Choix facultatifs du type de modèle, partagés par le minuteur de croquis et le dessin sur modèles. */
export default function PoseFilterCard({ all, filter, setFilter }: { all: PoseRecord[]; filter: PoseFilter; setFilter: (f: PoseFilter) => void }) {
  const myCount = all.length;
  const matching = all.filter((r) => matches(r, filter)).length;
  const filtered = Object.values(filter).some((v) => v.length > 0);
  return (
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
      <ChipGroup label="Couleur de peau" options={SKINS} value={filter.skin || []} onChange={(skin) => setFilter({ ...filter, skin })} />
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
        {filtered && all.some((r) => !r.frame && !r.sex && !r.age && !r.body && !r.skin && !r.clothes && !r.pieces?.length && !r.positions?.length) ? ' (les photos non classées sont exclues quand un filtre est actif)' : ''}
      </p>
    </div>
  );
}
