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

export async function loadMyPoses(): Promise<Blob[]> {
  try {
    const d = await db();
    return ((await d.get('kv', MY_KEY)) as Blob[] | undefined) || [];
  } catch {
    return [];
  }
}

export async function saveMyPoses(list: Blob[]) {
  const d = await db();
  await d.put('kv', list, MY_KEY);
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

/** Récupère n photos pour la séance, tirées au hasard parmi les photos de l'utilisateur. */
export async function fetchPoses(n: number): Promise<PosePhoto[]> {
  const list = await loadMyPoses();
  return shuffle(list)
    .slice(0, n)
    .map((b) => ({ url: URL.createObjectURL(b), credit: 'Ta photo' }));
}
