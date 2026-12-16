import { db } from './db';

/** Photos de modèles pour le minuteur de croquis : uniquement les photos ajoutées par l'utilisateur, enregistrées dans le téléphone. */

export interface PosePhoto {
  url: string;
  credit: string;
}

const shuffle = <T,>(a: T[]) => {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
};

// --- Mes photos (enregistrées sur l'appareil) ---

const MY_KEY = 'pose-photos';

export type Sex = 'femme' | 'homme';
export type Age = 'enfant' | 'ado' | '18-29' | '30-49' | '50-69' | '70+';
/** Niveau de tenue (du plus dénudé au plus habillé). */
export type Clothes = 'nu' | 'lingerie' | 'seconde-peau' | 'courte' | 'casual' | 'chic';
export type Frame = 'corps' | 'visage';
export type Body = 'skinny' | 'fit' | 'normal' | 'chubby' | 'big';
export type Skin = 'tres-claire' | 'claire' | 'mate' | 'brune' | 'foncee';
export type Position = 'debout' | 'assis' | 'allonge' | 'accroupi' | 'genoux' | 'quatre-pattes' | 'tete-en-bas' | 'penche' | 'cambre' | 'etire' | 'mouvement' | 'profil' | 'dos' | 'drole' | 'divers';

export type Rating = 'tout-public' | 'plus18';
/** Photo de modèle ou dessin à recopier (sans étiquette = photo). */
export type Kind = 'photo' | 'dessin';
export interface PoseTags {
  /** 'dessin' pour un dessin à recopier ; absent pour une photo. */
  kind?: Kind;
  /** Photo osée, réservée aux adultes (jamais avec un âge Enfant ou Ado). */
  plus18?: boolean;
  frame?: Frame;
  sex?: Sex;
  age?: Age;
  body?: Body;
  /** Couleur de peau. */
  skin?: Skin;
  clothes?: Clothes;
  /** Pièces de vêtement visibles, parmi celles du niveau de tenue. */
  pieces?: string[];
  /** Positions (plusieurs possibles). */
  positions?: Position[];
  /** Ancien format (une seule position) : converti en `positions` au chargement. */
  position?: Position;
}
export interface PoseRecord extends PoseTags {
  id: string;
  image: Blob;
}

export const KINDS: { v: Kind; l: string }[] = [
  { v: 'photo', l: 'Photo' },
  { v: 'dessin', l: 'Dessin à recopier' }
];
export const kindOf = (r: PoseTags): Kind => (r.kind === 'dessin' ? 'dessin' : 'photo');

export const SEX: { v: Sex; l: string }[] = [
  { v: 'femme', l: 'Femme' },
  { v: 'homme', l: 'Homme' }
];
export const AGES: { v: Age; l: string }[] = [
  { v: 'enfant', l: 'Enfant (0–12)' },
  { v: 'ado', l: 'Ado (13–17)' },
  { v: '18-29', l: '18–29 ans' },
  { v: '30-49', l: '30–49 ans' },
  { v: '50-69', l: '50–69 ans' },
  { v: '70+', l: '70–100 ans' }
];
export const FRAMES: { v: Frame; l: string }[] = [
  { v: 'corps', l: 'Corps' },
  { v: 'visage', l: 'Visage / tête' }
];
export const RATINGS: { v: Rating; l: string }[] = [
  { v: 'tout-public', l: 'Tout public' },
  { v: 'plus18', l: '+18 (osé)' }
];
export const BODIES: { v: Body; l: string }[] = [
  { v: 'skinny', l: 'Skinny' },
  { v: 'fit', l: 'Fit' },
  { v: 'normal', l: 'Normal' },
  { v: 'chubby', l: 'Chubby' },
  { v: 'big', l: 'Big' }
];
export const SKINS: { v: Skin; l: string }[] = [
  { v: 'tres-claire', l: 'Très claire' },
  { v: 'claire', l: 'Claire' },
  { v: 'mate', l: 'Mate' },
  { v: 'brune', l: 'Brune' },
  { v: 'foncee', l: 'Foncée' }
];
export const CLOTHES: { v: Clothes; l: string }[] = [
  { v: 'nu', l: 'Nu' },
  { v: 'lingerie', l: 'Lingerie / sous-vêtements' },
  { v: 'seconde-peau', l: 'Seconde peau (moulant)' },
  { v: 'courte', l: 'Tenue courte' },
  { v: 'casual', l: 'Casual' },
  { v: 'chic', l: 'Chic' }
];

const P = (l: string) => ({ v: l.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-'), l });
/** Pièces proposées pour chaque niveau de tenue (une même pièce peut apparaître dans plusieurs niveaux). */
export const LEVEL_PIECES: Record<Clothes, { v: string; l: string }[]> = {
  nu: [],
  lingerie: [
    'String', 'Culotte', 'Shorty', 'Tanga', 'Soutien-gorge', 'Bralette', 'Body', 'Bustier', 'Corset', 'Nuisette',
    'Déshabillé', 'Porte-jarretelles', 'Bas', 'Collants', 'Boxer', 'Slip', 'Peignoir'
  ].map(P),
  'seconde-peau': [
    'Legging', 'Cycliste', 'Brassière', 'Body', 'Justaucorps', 'Combinaison', 'Top moulant', 'T-shirt moulant',
    'Maillot de bain', 'Collants'
  ].map(P),
  courte: ['Short', 'Mini-jupe', 'Robe courte', 'Crop top', 'Débardeur', 'T-shirt', 'Maillot de bain', 'Chemise nouée'].map(P),
  casual: [
    'Jean', 'Pantalon', 'Jogging', 'Short', 'Jupe', 'Robe', 'T-shirt', 'Débardeur', 'Chemise', 'Pull', 'Sweat',
    'Gilet', 'Veste', 'Manteau', 'Baskets'
  ].map(P),
  chic: [
    'Costume', 'Tailleur', 'Blazer', 'Pantalon de tailleur', 'Chemise', 'Chemisier', 'Cravate', 'Jupe crayon',
    'Robe de soirée', 'Robe cocktail', 'Manteau', 'Talons', 'Escarpins'
  ].map(P)
};
/** Pièces proposées pour une liste de niveaux (sans doublons). */
export function piecesFor(levels: (Clothes | undefined)[]) {
  const out: { v: string; l: string }[] = [];
  for (const lv of levels) if (lv) for (const p of LEVEL_PIECES[lv]) if (!out.some((o) => o.v === p.v)) out.push(p);
  return out;
}
/** Ancien classement → nouveau. */
const OLD_CLOTHES: Record<string, Clothes> = { sport: 'seconde-peau', sexy: 'lingerie' };
const fixClothes = (c?: string): Clothes | undefined =>
  !c ? undefined : OLD_CLOTHES[c] || (CLOTHES.some((x) => x.v === c) ? (c as Clothes) : undefined);
export const POSITIONS: { v: Position; l: string }[] = [
  { v: 'debout', l: 'Debout' },
  { v: 'assis', l: 'Assis' },
  { v: 'allonge', l: 'Allongé' },
  { v: 'accroupi', l: 'Accroupi' },
  { v: 'genoux', l: 'À genoux' },
  { v: 'quatre-pattes', l: 'À quatre pattes' },
  { v: 'tete-en-bas', l: 'Tête en bas' },
  { v: 'penche', l: 'Penché' },
  { v: 'cambre', l: 'Cambré' },
  { v: 'etire', l: 'Étiré' },
  { v: 'mouvement', l: 'En mouvement' },
  { v: 'profil', l: 'De profil' },
  { v: 'dos', l: 'De dos' },
  { v: 'drole', l: 'Drôle' },
  { v: 'divers', l: 'Divers' }
];

/** Mineurs : jamais associés aux tenues « nu » ou « lingerie » (ni à leurs pièces), ni au classement ni au filtrage. */
export const MINOR_AGES: Age[] = ['enfant', 'ado'];
export const ADULT_ONLY_CLOTHES: Clothes[] = ['nu', 'lingerie'];
const ADULT_ONLY_PIECES = new Set(LEVEL_PIECES.lingerie.map((p) => p.v));
export const isAdultOnlyPiece = (p: string) => ADULT_ONLY_PIECES.has(p);
export const isMinor = (a?: Age) => !!a && MINOR_AGES.includes(a);
export const isAdultOnly = (c?: Clothes) => !!c && ADULT_ONLY_CLOTHES.includes(c);

/** Applique des étiquettes en respectant la règle ci-dessus. */
export function cleanTags(t: PoseTags): PoseTags {
  const o = { ...t };
  if (o.kind !== 'dessin') delete o.kind;
  o.clothes = fixClothes(o.clothes);
  if (isMinor(o.age) && isAdultOnly(o.clothes)) delete o.clothes;
  if (!o.plus18 || isMinor(o.age)) delete o.plus18;
  // Pièces : seulement celles du niveau de tenue, jamais de lingerie pour un mineur.
  const allowed = new Set(piecesFor([o.clothes]).map((p) => p.v));
  o.pieces = (o.pieces || []).filter((p) => allowed.has(p) && !(isMinor(o.age) && isAdultOnlyPiece(p)));
  if (!o.clothes) delete o.clothes;
  if (!o.pieces.length) delete o.pieces;
  // Positions : plusieurs possibles (l'ancienne position unique est reprise).
  const okPos = new Set(POSITIONS.map((x) => x.v));
  o.positions = [...new Set([...(o.positions || []), ...(o.position ? [o.position] : [])])].filter((p) => okPos.has(p));
  delete o.position;
  if (!o.positions.length) delete o.positions;
  return o;
}

const newId = () => Math.random().toString(36).slice(2) + Date.now().toString(36);

/** Accepte l'ancien format (liste d'images sans étiquettes). */
export function toRecords(list: unknown[]): PoseRecord[] {
  return list
    .map((x) => (x instanceof Blob ? { id: newId(), image: x } : (x as PoseRecord)))
    .filter((r) => r && r.image instanceof Blob)
    .map((r) => ({ ...cleanTags(r), id: r.id || newId(), image: r.image }));
}

export async function loadMyPoses(): Promise<PoseRecord[]> {
  try {
    const d = await db();
    const list = toRecords(((await d.get('kv', MY_KEY)) as unknown[] | undefined) || []);
    // Safari : une image lue dans la base puis réenregistrée telle quelle peut devenir illisible.
    // On en garde une copie en mémoire, qui sera réenregistrée proprement au prochain classement.
    return await Promise.all(
      list.map(async (r) => {
        try {
          return { ...r, image: new Blob([await r.image.arrayBuffer()], { type: r.image.type || 'image/jpeg' }) };
        } catch {
          return r;
        }
      })
    );
  } catch {
    return [];
  }
}

export async function saveMyPoses(list: PoseRecord[]) {
  const d = await db();
  await d.put('kv', list.map((r) => ({ ...cleanTags(r), id: r.id, image: r.image })), MY_KEY);
}

export async function addMyPoses(images: Blob[], tags: PoseTags = {}): Promise<PoseRecord[]> {
  const cur = await loadMyPoses();
  const added = images.map((image) => ({ ...cleanTags(tags), id: newId(), image }));
  await saveMyPoses([...cur, ...added]);
  return added;
}

// --- Filtres de séance (aucun critère obligatoire : une liste vide = tous) ---

export interface PoseFilter {
  kind: Kind[];
  frame: Frame[];
  rating: Rating[];
  sex: Sex[];
  age: Age[];
  body: Body[];
  skin: Skin[];
  clothes: Clothes[];
  pieces: string[];
  position: Position[];
}
export const emptyFilter = (): PoseFilter => ({ kind: [], frame: [], rating: [], sex: [], age: [], body: [], skin: [], clothes: [], pieces: [], position: [] });

const FILTER_KEY = 'dm-croquis-filtre';
export function loadFilter(): PoseFilter {
  try {
    const f: PoseFilter = { ...emptyFilter(), ...JSON.parse(localStorage.getItem(FILTER_KEY) || '{}') };
    f.clothes = [...new Set(f.clothes.map((c) => fixClothes(c)).filter((c): c is Clothes => !!c))];
    const ok = new Set(piecesFor(f.clothes).map((p) => p.v));
    f.pieces = f.pieces.filter((p) => ok.has(p));
    return f;
  } catch {
    return emptyFilter();
  }
}
export function saveFilter(f: PoseFilter) {
  try {
    localStorage.setItem(FILTER_KEY, JSON.stringify(f));
  } catch {
    /* stockage indisponible */
  }
}

export function matches(r: PoseTags, f: PoseFilter) {
  if (isMinor(r.age) && isAdultOnly(r.clothes)) return false;
  if (r.plus18 && isMinor(r.age)) return false;
  if (f.kind.length && !f.kind.includes(kindOf(r))) return false;
  if (f.rating.length && !f.rating.includes(r.plus18 ? 'plus18' : 'tout-public')) return false;
  if (f.rating.includes('plus18') && isMinor(r.age)) return false;
  if (f.frame.length && !(r.frame && f.frame.includes(r.frame))) return false;
  if (f.sex.length && !(r.sex && f.sex.includes(r.sex))) return false;
  if (f.age.length && !(r.age && f.age.includes(r.age))) return false;
  if (f.body.length && !(r.body && f.body.includes(r.body))) return false;
  if (f.skin.length && !(r.skin && f.skin.includes(r.skin))) return false;
  if (f.clothes.length && !(r.clothes && f.clothes.includes(r.clothes))) return false;
  if (f.pieces.length && !(r.pieces || []).some((p) => f.pieces.includes(p))) return false;
  if (f.position.length && !(r.positions || []).some((p) => f.position.includes(p))) return false;
  if ((f.clothes.some(isAdultOnly) || f.pieces.some(isAdultOnlyPiece)) && isMinor(r.age)) return false;
  return true;
}

/** Réduit une photo à 1600 px de côté pour économiser la place sur le téléphone. */
export async function shrinkPhoto(file: Blob): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    if (k === 1 && file.size < 900_000) return file;
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k);
    c.height = Math.round(bmp.height * k);
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise<Blob>((res) => c.toBlob((b) => res(b || file), 'image/jpeg', 0.86));
  } catch {
    return file;
  }
}

/** Récupère n photos pour la séance, tirées au hasard parmi les photos de l'utilisateur qui correspondent aux filtres. */
export async function fetchPoses(n: number, f: PoseFilter = emptyFilter()): Promise<PosePhoto[]> {
  const list = (await loadMyPoses()).filter((r) => matches(r, f));
  return shuffle(list)
    .slice(0, n)
    .map((r) => ({ url: URL.createObjectURL(r.image), credit: 'Ta photo' }));
}
