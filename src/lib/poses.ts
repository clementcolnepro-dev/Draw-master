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
export type Clothes = 'nu' | 'sport' | 'casual' | 'chic' | 'sexy';
export type Position = 'debout' | 'assis' | 'allonge' | 'dos' | 'drole' | 'divers';

export interface PoseTags {
  sex?: Sex;
  age?: Age;
  clothes?: Clothes;
  position?: Position;
}
export interface PoseRecord extends PoseTags {
  id: string;
  image: Blob;
}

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
export const CLOTHES: { v: Clothes; l: string }[] = [
  { v: 'nu', l: 'Nu' },
  { v: 'sport', l: 'Sport' },
  { v: 'casual', l: 'Casual' },
  { v: 'chic', l: 'Chic' },
  { v: 'sexy', l: 'Sexy' }
];
export const POSITIONS: { v: Position; l: string }[] = [
  { v: 'debout', l: 'Debout' },
  { v: 'assis', l: 'Assis' },
  { v: 'allonge', l: 'Allongé' },
  { v: 'dos', l: 'De dos' },
  { v: 'drole', l: 'Drôle' },
  { v: 'divers', l: 'Divers' }
];

/** Mineurs : jamais associés aux tenues « nu » ou « sexy », ni au classement ni au filtrage. */
export const MINOR_AGES: Age[] = ['enfant', 'ado'];
export const ADULT_ONLY_CLOTHES: Clothes[] = ['nu', 'sexy'];
export const isMinor = (a?: Age) => !!a && MINOR_AGES.includes(a);
export const isAdultOnly = (c?: Clothes) => !!c && ADULT_ONLY_CLOTHES.includes(c);

/** Applique des étiquettes en respectant la règle ci-dessus. */
export function cleanTags(t: PoseTags): PoseTags {
  const o = { ...t };
  if (isMinor(o.age) && isAdultOnly(o.clothes)) delete o.clothes;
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
    return toRecords(((await d.get('kv', MY_KEY)) as unknown[] | undefined) || []);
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
  sex: Sex[];
  age: Age[];
  clothes: Clothes[];
  position: Position[];
}
export const emptyFilter = (): PoseFilter => ({ sex: [], age: [], clothes: [], position: [] });

const FILTER_KEY = 'dm-croquis-filtre';
export function loadFilter(): PoseFilter {
  try {
    return { ...emptyFilter(), ...JSON.parse(localStorage.getItem(FILTER_KEY) || '{}') };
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
  if (f.sex.length && !(r.sex && f.sex.includes(r.sex))) return false;
  if (f.age.length && !(r.age && f.age.includes(r.age))) return false;
  if (f.clothes.length && !(r.clothes && f.clothes.includes(r.clothes))) return false;
  if (f.position.length && !(r.position && f.position.includes(r.position))) return false;
  if (f.clothes.some(isAdultOnly) && isMinor(r.age)) return false;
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
