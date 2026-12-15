import { db } from './db';
import { toRecords } from './poses';

/**
 * Sauvegarde complète des données enregistrées sur le téléphone, dans un seul fichier .zip :
 *  - photos-modeles/      → photos du minuteur de croquis
 *  - modeles-perso/<nom>/ → images des modèles pas à pas créés dans l'app
 *  - fichiers/            → autres images (anciens dessins…)
 *  - draw-master.json     → progression, réglages, légendes (les images y sont référencées par leur chemin)
 * Le zip s'ouvre aussi dans l'app Fichiers de l'iPhone pour voir les photos.
 */

const MANIFEST = 'draw-master.json';
const LS_KEYS = ['dm-livre', 'dm-viewer-prefs', 'dm-croquis-filtre', 'dm-calque-prefs'];
const POSE_KEY = 'pose-photos';

interface Manifest {
  app: 'draw-master';
  version: 1;
  createdAt: string;
  kv: Record<string, unknown>;
  customGuides: unknown[];
  drawings: unknown[];
  localStorage: Record<string, string>;
}

// ---------- CRC32 ----------
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf: Uint8Array) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

// ---------- Écriture zip (sans compression : les photos sont déjà compressées) ----------
interface ZipEntry {
  name: string;
  data: Blob;
}

async function buildZip(entries: ZipEntry[], onProgress?: (done: number, total: number) => void): Promise<Blob> {
  const enc = new TextEncoder();
  const parts: BlobPart[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  const d = new Date();
  const dosTime = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const dosDate = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();

  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    const name = enc.encode(e.name);
    const bytes = new Uint8Array(await e.data.arrayBuffer());
    const crc = crc32(bytes);
    const size = bytes.length;

    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true);
    lh.setUint16(4, 20, true);
    lh.setUint16(6, 0x0800, true); // noms en UTF-8
    lh.setUint16(8, 0, true); // stocké
    lh.setUint16(10, dosTime, true);
    lh.setUint16(12, dosDate, true);
    lh.setUint32(14, crc, true);
    lh.setUint32(18, size, true);
    lh.setUint32(22, size, true);
    lh.setUint16(26, name.length, true);
    lh.setUint16(28, 0, true);
    parts.push(lh.buffer, name as Uint8Array<ArrayBuffer>, e.data);

    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true);
    ch.setUint16(4, 20, true);
    ch.setUint16(6, 20, true);
    ch.setUint16(8, 0x0800, true);
    ch.setUint16(10, 0, true);
    ch.setUint16(12, dosTime, true);
    ch.setUint16(14, dosDate, true);
    ch.setUint32(16, crc, true);
    ch.setUint32(20, size, true);
    ch.setUint32(24, size, true);
    ch.setUint16(28, name.length, true);
    ch.setUint32(42, offset, true);
    const c = new Uint8Array(46 + name.length);
    c.set(new Uint8Array(ch.buffer), 0);
    c.set(name, 46);
    central.push(c);

    offset += 30 + name.length + size;
    onProgress?.(i + 1, entries.length);
  }

  const cdSize = central.reduce((s, c) => s + c.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, cdSize, true);
  end.setUint32(16, offset, true);
  return new Blob([...parts, ...(central as Uint8Array<ArrayBuffer>[]), end.buffer], { type: 'application/zip' });
}

// ---------- Lecture zip (fichiers stockés sans compression, comme ceux créés ci-dessus) ----------
async function readZip(file: Blob): Promise<Map<string, Blob>> {
  const tailLen = Math.min(file.size, 65_557);
  const tail = new DataView(await file.slice(file.size - tailLen).arrayBuffer());
  let eocd = -1;
  for (let i = tailLen - 22; i >= 0; i--) if (tail.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('Ce fichier n’est pas une sauvegarde Draw Master.');
  const count = tail.getUint16(eocd + 10, true);
  const cdSize = tail.getUint32(eocd + 12, true);
  const cdOff = tail.getUint32(eocd + 16, true);
  const cd = new DataView(await file.slice(cdOff, cdOff + cdSize).arrayBuffer());
  const dec = new TextDecoder();
  const out = new Map<string, Blob>();
  let p = 0;
  for (let i = 0; i < count; i++) {
    if (cd.getUint32(p, true) !== 0x02014b50) throw new Error('Sauvegarde endommagée.');
    const method = cd.getUint16(p + 10, true);
    const size = cd.getUint32(p + 20, true);
    const nLen = cd.getUint16(p + 28, true);
    const xLen = cd.getUint16(p + 30, true);
    const cLen = cd.getUint16(p + 32, true);
    const lho = cd.getUint32(p + 42, true);
    const name = dec.decode(new Uint8Array(cd.buffer, p + 46, nLen));
    p += 46 + nLen + xLen + cLen;
    if (method !== 0) throw new Error('Format de sauvegarde non pris en charge (fichier recompressé ?).');
    const lh = new DataView(await file.slice(lho, lho + 30).arrayBuffer());
    const start = lho + 30 + lh.getUint16(26, true) + lh.getUint16(28, true);
    out.set(name, file.slice(start, start + size, mimeOf(name)));
  }
  return out;
}

// ---------- Utilitaires ----------
const extOf = (b: Blob) => (b.type.includes('png') ? 'png' : b.type.includes('webp') ? 'webp' : b.type.includes('heic') ? 'heic' : 'jpg');
const mimeOf = (name: string) =>
  name.endsWith('.png') ? 'image/png' : name.endsWith('.webp') ? 'image/webp' : name.endsWith('.heic') ? 'image/heic' : name.endsWith('.json') ? 'application/json' : 'image/jpeg';
const pad = (n: number, w = 3) => String(n).padStart(w, '0');
const safe = (s: string) => s.replace(/[^\p{L}\p{N} _-]+/gu, '').trim().slice(0, 40) || 'modele';

type BlobRef = { $blob: string };
const isRef = (v: unknown): v is BlobRef => !!v && typeof v === 'object' && typeof (v as BlobRef).$blob === 'string';

/** Remplace chaque image par une référence vers un fichier du zip. */
function packBlobs(v: unknown, files: ZipEntry[], name: (b: Blob) => string): unknown {
  if (v instanceof Blob) {
    const path = name(v);
    files.push({ name: path, data: v });
    return { $blob: path };
  }
  if (Array.isArray(v)) return v.map((x) => packBlobs(x, files, name));
  if (v && typeof v === 'object') {
    const o: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) o[k] = packBlobs(x, files, name);
    return o;
  }
  return v;
}
function unpackBlobs(v: unknown, files: Map<string, Blob>): unknown {
  if (isRef(v)) {
    const b = files.get(v.$blob);
    if (!b) throw new Error(`Image manquante dans la sauvegarde : ${v.$blob}`);
    return b;
  }
  if (Array.isArray(v)) return v.map((x) => unpackBlobs(x, files));
  if (v && typeof v === 'object') {
    const o: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) o[k] = unpackBlobs(x, files);
    return o;
  }
  return v;
}

// ---------- API ----------
export interface BackupSummary {
  poses: number;
  customGuides: number;
  images: number;
}

export async function summary(): Promise<BackupSummary> {
  const d = await db();
  const poses = ((await d.get('kv', POSE_KEY)) as unknown[] | undefined) || [];
  const guides = await d.getAll('customGuides');
  const drawings = await d.getAll('drawings');
  const images = poses.length + guides.reduce((s, g) => s + g.steps.length, 0) + drawings.length * 2;
  return { poses: poses.length, customGuides: guides.length, images };
}

export async function exportBackup(onProgress?: (done: number, total: number) => void): Promise<File> {
  const d = await db();
  const files: ZipEntry[] = [];
  const kv: Record<string, unknown> = {};
  for (const key of await d.getAllKeys('kv')) {
    const k = String(key);
    let i = 0;
    const folder = k === POSE_KEY ? 'photos-modeles' : `fichiers/${safe(k)}`;
    kv[k] = packBlobs(await d.get('kv', key), files, (b) => `${folder}/${pad(++i)}.${extOf(b)}`);
  }
  const customGuides = (await d.getAll('customGuides')).map((g, gi) => {
    let i = 0;
    const folder = `modeles-perso/${pad(gi + 1, 2)} ${safe(g.title)}`;
    return packBlobs(g, files, (b) => `${folder}/${pad(++i, 2)}.${extOf(b)}`);
  });
  let di = 0;
  const drawings = (await d.getAll('drawings')).map((r) => packBlobs(r, files, (b) => `fichiers/dessins/${pad(++di)}.${extOf(b)}`));
  const ls: Record<string, string> = {};
  for (const k of LS_KEYS) {
    try {
      const v = localStorage.getItem(k);
      if (v !== null) ls[k] = v;
    } catch {
      /* stockage indisponible */
    }
  }
  const manifest: Manifest = { app: 'draw-master', version: 1, createdAt: new Date().toISOString(), kv, customGuides, drawings, localStorage: ls };
  files.unshift({ name: MANIFEST, data: new Blob([JSON.stringify(manifest, null, 1)], { type: 'application/json' }) });
  const zip = await buildZip(files, onProgress);
  const day = new Date().toISOString().slice(0, 10);
  return new File([zip], `Draw-Master-sauvegarde-${day}.zip`, { type: 'application/zip' });
}

async function fingerprint(b: Blob) {
  return `${b.size}:${crc32(new Uint8Array(await b.arrayBuffer()))}`;
}

/**
 * Ajoute le contenu d'une sauvegarde aux données du téléphone, sans rien effacer :
 * les photos de modèles déjà présentes ne sont pas dupliquées, les modèles perso sont ajoutés
 * (ou mis à jour s'ils existent déjà), la progression et les réglages ne sont repris que s'ils manquent.
 */
export async function importBackup(file: Blob): Promise<{ poses: number; customGuides: number }> {
  const files = await readZip(file);
  const mf = files.get(MANIFEST);
  if (!mf) throw new Error('Ce fichier n’est pas une sauvegarde Draw Master.');
  const m = JSON.parse(await mf.text()) as Manifest;
  if (m.app !== 'draw-master') throw new Error('Ce fichier n’est pas une sauvegarde Draw Master.');

  const d = await db();
  let addedPoses = 0;
  for (const [k, raw] of Object.entries(m.kv || {})) {
    const val = unpackBlobs(raw, files);
    if (k === POSE_KEY) {
      const cur = toRecords(((await d.get('kv', POSE_KEY)) as unknown[] | undefined) || []);
      const prints = await Promise.all(cur.map((r) => fingerprint(r.image)));
      const index = new Map(prints.map((f, i) => [f, i]));
      const add = [];
      let retagged = 0;
      for (const r of toRecords(val as unknown[])) {
        const f = await fingerprint(r.image);
        const i = index.get(f);
        if (i === undefined) {
          index.set(f, -1);
          add.push({ ...r, image: new Blob([await r.image.arrayBuffer()], { type: r.image.type }) });
        } else if (i >= 0) {
          // Photo déjà présente : on reprend le classement de la sauvegarde.
          const { id, image } = cur[i];
          cur[i] = { ...r, id, image };
          retagged++;
        }
      }
      if (add.length || retagged) await d.put('kv', [...cur, ...add], POSE_KEY);
      addedPoses = add.length;
    } else if ((await d.get('kv', k)) === undefined) {
      await d.put('kv', await materialize(val), k);
    }
  }
  const guides = m.customGuides || [];
  for (const g of guides) await d.put('customGuides', (await materialize(unpackBlobs(g, files))) as never);
  for (const r of m.drawings || []) {
    const rec = (await materialize(unpackBlobs(r, files))) as { id: string };
    if (!(await d.get('drawings', rec.id))) await d.put('drawings', rec as never);
  }
  for (const [k, v] of Object.entries(m.localStorage || {})) {
    try {
      if (localStorage.getItem(k) === null) localStorage.setItem(k, v);
    } catch {
      /* stockage indisponible */
    }
  }
  return { poses: addedPoses, customGuides: guides.length };
}

/** Copie les images en mémoire : un morceau de fichier ne doit pas être enregistré tel quel (Safari). */
async function materialize(v: unknown): Promise<unknown> {
  if (v instanceof Blob) return new Blob([await v.arrayBuffer()], { type: v.type });
  if (Array.isArray(v)) return Promise.all(v.map(materialize));
  if (v && typeof v === 'object') {
    const o: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) o[k] = await materialize(x);
    return o;
  }
  return v;
}
