import type { Guide, GuideCategory, GuideGroup } from './types';

/*
 * Arborescence de l'onglet « Dessiner » : catégorie → sous-catégorie → modèle.
 * Chaque modèle est un emplacement « à venir » tant qu'il n'a pas ses planches.
 * Pour ajouter les planches d'un modèle : mettre les images dans public/guides/<id>/01.jpg, 02.jpg…
 * puis les recadrer avec `python3 scripts/crop-guides.py <id>` et les déclarer dans `planches` ci-dessous (id → titres des étapes).
 */

/** Planches disponibles : id du modèle → étapes (titre, ou [titre, astuce]) ; une image par étape. */
const planches: Record<string, (string | [string, string])[]> = {
  'corps-femme-face': [
    ['Tête et cou sur l’axe', 'Trace l’axe vertical et les repères : la tête mesure 1/8 de la hauteur, du haut du crâne au menton.'],
    ['Cage thoracique et épaules', 'La cage descend jusqu’au-dessus du nombril ; les épaules sont des sphères aux coins du haut.'],
    ['Ventre et bassin', 'Un cercle pour le ventre, puis le bassin et les hanches : le pubis tombe pile à la moitié du corps.'],
    ['Bras et mains', 'Le coude arrive au niveau de la taille, le poignet au niveau du pubis.'],
    ['Jambes et pieds', 'Mi-cuisse, dessous du genou, bas du mollet : chaque repère vaut une tête.'],
    ['Poitrine', 'Les mamelons sont sur la 2e ligne ; la poitrine repose sur la cage thoracique.'],
    ['Contour sur les repères', 'Repasse le contour définitif par-dessus la construction.'],
    ['Contour propre', 'Efface la construction : il ne reste que la silhouette.'],
    ['Masse d’ombre', 'Lumière en haut à gauche : remplis tout le côté ombre d’une seule valeur claire, sans dégradé.'],
    ['Ombres propres', 'Fonce la zone juste après la limite ombre/lumière ; les ombres portées sont plus nettes.'],
    ['Modelé des volumes', 'Fonds les transitions pour arrondir chaque forme ; laisse le papier blanc pour les lumières.'],
    ['Repères anatomiques', 'Clavicules, cage, ligne blanche, crêtes iliaques, genoux : reste subtil.'],
    ['Visage et cheveux', 'Orbites dans l’ombre, plans du nez, cheveux tirés en chignon qui suivent le crâne.'],
    ['Renforcer la lumière', 'Monte le contraste : côté droit nettement plus sombre, lumières propres.'],
    ['Rendu final', 'Accents les plus sombres aux points de contact, contour perdu côté lumière et marqué côté ombre.']
  ],
  'corps-femme-dos': [
    ['Tête et cou sur l’axe', 'Mêmes repères que de face : la tête fait 1/8 de la hauteur ; de dos, on ne voit que le crâne et la nuque.'],
    ['Cage thoracique et épaules', 'La cage descend jusqu’au-dessus du nombril ; les épaules sont des sphères aux coins du haut.'],
    ['Taille et bassin', 'Le bassin et les fessiers : le pli sous les fesses tombe juste sous la ligne du pubis.'],
    ['Jambes et pieds', 'Genoux sous la 6e ligne ; de dos, on voit les talons et à peine les orteils.'],
    ['Bras et mains', 'Coude au niveau de la taille, poignet au niveau du pubis ; de dos, on voit le dos des mains.'],
    ['Construction complète', 'Vérifie toutes les formes ensemble avant de passer au contour.'],
    ['Contour propre', 'Nuque, omoplates suggérées, creux de la taille, fessiers, mollets : il ne reste que la silhouette.'],
    ['Limite ombre/lumière', 'Lumière en haut à gauche : un trait léger sépare la lumière de l’ombre sur chaque forme.'],
    ['Masse d’ombre', 'Une seule valeur claire, en hachures parallèles, sur tout le côté droit de chaque forme.'],
    ['Ombres propres et portées', 'Fonce la bande juste après la limite ; pli fessier, entre les cuisses et derrière les genoux plus nets.'],
    ['Modelé et anatomie', 'Fonds les hachures : nuque, omoplates, sillon de la colonne, fossettes au-dessus des fesses, creux des genoux.'],
    ['Omoplates et colonne', 'Renforce le bord interne des omoplates et le trapèze, sans muscler le dos.'],
    ['Ombre au sol', 'Petite ombre portée sous les talons, décalée vers la droite comme la lumière.'],
    ['Rendu final', 'Chignon qui suit l’arrondi du crâne, oreilles et mains structurées, accents sombres aux points de contact.']
  ],
  'corps-femme-profil': [
    ['Axe et repères', 'Mêmes lignes que de face et de dos : 8 têtes, du haut du crâne au dessous du pied.'],
    ['Tête et cou', 'De profil, le crâne déborde nettement vers l’arrière ; la mâchoire descend en biais jusqu’au menton.'],
    ['Cage thoracique et épaule', 'La cage penche légèrement vers l’arrière ; l’épaule est une sphère posée au-dessus de l’axe.'],
    ['Poitrine', 'Elle part du haut de la cage et sa pointe tombe sur la ligne des mamelons.'],
    ['Ventre et bassin', 'Un cercle pour le ventre au-dessus du nombril, puis le bassin : le pubis tombe à la moitié du corps.'],
    ['Jambe et pied', 'Genou sous la 6e ligne, cheville au-dessus du dessous du pied ; le talon est en arrière de l’axe.'],
    ['Bras et main', 'Coude au niveau de la taille, poignet au niveau du pubis : le bras pend le long du corps.'],
    ['Contour propre', 'Efface la construction : cambrure du dos, fessier, ventre et poitrine forment une ligne en S.'],
    ['Limite ombre/lumière', 'Lumière en haut à gauche, devant elle : un trait léger sépare la lumière de l’ombre sur chaque forme.'],
    ['Masse d’ombre', 'Une seule valeur claire, en hachures parallèles, sur tout l’arrière de chaque forme : nuque, dos, fessier, arrière des jambes.'],
    ['Ombres propres et modelé', 'Fonce la bande juste après la limite, ajoute les ombres portées (sous la poitrine, sous le fessier) et arrondis les volumes.'],
    ['Repères anatomiques', 'Clavicule, creux des reins, crête iliaque, rotule, tendon d’Achille : reste subtil.'],
    ['Visage et cheveux', 'Profil structuré (orbite, nez, lèvres, menton), oreille, cheveux tirés en chignon bas qui suivent le crâne.'],
    ['Rendu final', 'Contraste renforcé, accents sombres aux points de contact, contour perdu côté lumière, petite ombre au sol sous les pieds.']
  ],
  'corps-femme-trois-quarts': [
    ['Tête et cou', 'Une sphère pour le crâne, coupée par la croix du visage tournée vers la gauche ; un cylindre pour le cou.'],
    ['Cage thoracique et épaules', 'Une boîte en perspective : on voit sa face avant et son côté. Elle descend jusqu’au-dessus du nombril ; une sphère à chaque épaule.'],
    ['Ligne médiane', 'La ligne du milieu du buste suit la face avant de la boîte : c’est elle qui place la poitrine et le nombril en 3/4.'],
    ['Ventre et bassin', 'Une sphère pour le ventre, puis le bassin en boîte : sa pointe basse tombe au pubis, à la moitié du corps.'],
    ['Jambes et pieds', 'Cuisses et mollets en cylindres, sphères aux genoux et aux chevilles ; le pied le plus proche est plus long, l’autre plus raccourci.'],
    ['Bras et mains', 'Coude au niveau de la taille, poignet au niveau du pubis ; le bras du fond est presque caché par le corps.'],
    ['Contour sur la construction', 'Fais passer le contour définitif autour des volumes : épaule, poitrine, creux de la taille, hanche, genoux.'],
    ['Contour propre', 'Efface la construction : il ne reste que la silhouette.'],
    ['Limite ombre/lumière', 'Lumière en haut à gauche : un trait léger sépare la face éclairée du côté dans l’ombre, sur chaque forme.'],
    ['Masse d’ombre', 'Une seule valeur claire, en hachures parallèles, sur tout le côté droit de chaque forme.'],
    ['Ombres propres et portées', 'Fonce la bande juste après la limite ; ombres portées nettes sous la mâchoire, sous la poitrine, entre les jambes.'],
    ['Modelé et repères', 'Fonds les hachures pour arrondir chaque volume, puis place en douceur clavicules, nombril, rotules et chevilles.'],
    ['Visage, cheveux et rendu final', 'Visage de trois quarts structuré, chignon bas qui suit le crâne, contraste final côté ombre.']
  ]
};

const imgs = (id: string, n: number) => Array.from({ length: n }, (_, i) => `guides/${id}/${String(i + 1).padStart(2, '0')}.jpg`);

function slot(id: string, title: string, short: string): Guide {
  const steps = planches[id];
  if (steps?.length)
    return {
      id,
      title,
      short,
      level: 'Moyen',
      viewBox: '',
      layers: [],
      images: imgs(id, steps.length),
      author: 'Clément (construction) · rendu Gemini',
      steps: steps.map((t) => (typeof t === 'string' ? { title: t } : { title: t[0], tip: t[1] }))
    };
  return { id, title, short, level: 'Moyen', viewBox: '', layers: [], steps: [], pending: true };
}

/** Sous-catégorie : chaque vue [suffixe d'id, nom] devient un modèle. */
function group(id: string, title: string, views: [string, string][]): GuideGroup {
  return { id, title, guides: views.map(([v, label]) => slot(`${id}-${v}`, `${title} — ${label.toLowerCase()}`, label)) };
}

/** Dossier contenant des sous-dossiers. */
function folder(id: string, title: string, subgroups: GuideGroup[]): GuideGroup {
  return { id, title, subgroups, guides: subgroups.flatMap((g) => g.guides) };
}

/** Éléments du visage pour un sexe donné : f = 'femme' | 'homme'. */
function elementsVisage(f: 'femme' | 'homme'): GuideGroup {
  const de = f === 'femme' ? 'de femme' : 'd’homme';
  const sourcils: [string, string][] = [['face', 'De face'], ['profil', 'De profil'], ['45', 'À 45°']];
  return folder(`elements-${f}`, f === 'femme' ? 'Femme' : 'Homme', [
    group(`yeux-${f}`, `Yeux ${de}`, vuesElement),
    group(`bouche-${f}`, `Bouche ${de}`, [...vuesElement, ['sourire', 'Sourire']]),
    group(`nez-${f}`, `Nez ${de}`, vuesElement),
    group(`oreille-${f}`, `Oreille ${de}`, vuesOreille),
    group(`sourcils-${f}`, `Sourcils ${de}`, sourcils)
  ]);
}

function category(id: string, title: string, subtitle: string, icon: string, groups: GuideGroup[]): GuideCategory {
  return { id, title, subtitle, icon, groups, guides: groups.flatMap((g) => g.guides) };
}

const posesCorps = (f: boolean): [string, string][] => [
  ['face', 'De face'],
  ['dos', 'De dos'],
  ['profil', 'De profil'],
  ['trois-quarts', 'De trois quarts'],
  ['assis', f ? 'Assise' : 'Assis'],
  ['penche-avant', f ? 'Penchée en avant' : 'Penché en avant'],
  ['penche-arriere', f ? 'Penchée en arrière' : 'Penché en arrière'],
  ['cambre', f ? 'Cambrée' : 'Cambré'],
  ['accroupi', f ? 'Accroupie' : 'Accroupi'],
  ['genoux', 'À genoux'],
  ['dehanche', f ? 'Déhanchée (appui sur une jambe)' : 'Déhanché (appui sur une jambe)'],
  ['allonge', f ? 'Allongée' : 'Allongé']
];

const vuesVisage: [string, string][] = [
  ['face', 'De face'],
  ['dos', 'De dos'],
  ['profil', 'De profil'],
  ['45', 'À 45°'],
  ['penche-avant', 'Penché en avant'],
  ['penche-arriere', 'Penché en arrière']
];

const vuesElement: [string, string][] = [
  ['face', 'De face'],
  ['profil', 'De profil'],
  ['45', 'À 45°'],
  ['haut', 'Vu de haut'],
  ['bas', 'Vu de bas']
];

const vuesOreille: [string, string][] = [
  ['profil', 'De profil'],
  ['face', 'De face'],
  ['45', 'À 45°'],
  ['dos', 'De dos']
];

const parties: [string, string][] = [
  ['cou-epaules', 'Cou et épaules'],
  ['torse', 'Torse'],
  ['dos', 'Dos'],
  ['bras', 'Bras'],
  ['bassin', 'Bassin'],
  ['bas-ventre', 'Bas-ventre'],
  ['fessier', 'Fessier'],
  ['jambes', 'Jambes'],
  ['mains', 'Mains'],
  ['pieds', 'Pieds']
];

export const guideCategories: GuideCategory[] = [
  category('corps', 'Corps', 'Le corps entier, dans toutes les poses', '⟟', [
    group('corps-femme', 'Corps de femme', posesCorps(true)),
    group('corps-homme', 'Corps d’homme', posesCorps(false))
  ]),
  category('tete', 'Tête et visage', 'La tête sous tous les angles', '◯', [
    group('visage-femme', 'Visage de femme', vuesVisage),
    group('visage-homme', 'Visage d’homme', vuesVisage)
  ]),
  category('elements', 'Éléments du visage', 'Yeux, bouche, nez, oreilles, sourcils', '◉', [
    elementsVisage('femme'),
    elementsVisage('homme')
  ]),
  category('parties', 'Parties du corps', 'Torse, bassin, fessier, mains, pieds…', '✋', [
    group('partie-femme', 'Femme', parties),
    group('partie-homme', 'Homme', parties)
  ]),
  category('cheveux', 'Cheveux et barbe', 'Coiffures et pilosité', '〰', [
    group('cheveux-femme', 'Cheveux de femme', [
      ['longs', 'Longs lâchés'],
      ['queue', 'Queue de cheval'],
      ['chignon', 'Chignon'],
      ['boucles', 'Bouclés'],
      ['courts', 'Courts']
    ]),
    group('cheveux-homme', 'Cheveux et barbe d’homme', [
      ['courts', 'Cheveux courts'],
      ['mi-longs', 'Cheveux mi-longs'],
      ['barbe-courte', 'Barbe courte'],
      ['barbe-longue', 'Barbe longue']
    ])
  ]),
  category('vetements', 'Vêtements et plis', 'Tissus, plis, habits', '≋', [
    group('vetement', 'Vêtements', [
      ['tshirt', 'T-shirt'],
      ['chemise', 'Chemise'],
      ['jean', 'Jean'],
      ['robe', 'Robe'],
      ['veste', 'Veste'],
      ['sous-vetements', 'Sous-vêtements et maillot']
    ]),
    group('plis', 'Plis', [
      ['tension', 'Tissu suspendu (point de tension)'],
      ['compression', 'Manche retroussée (compression)'],
      ['drape', 'Drapé entre deux points'],
      ['genou', 'Pantalon au genou plié']
    ])
  ]),
  category('bases', 'Bases : volumes et ombres', 'Sphère, cube, matières', '◐', [
    group('base', 'Bases', [
      ['volumes', 'Cube, cylindre, sphère'],
      ['sphere', 'Sphère ombrée'],
      ['perspective', 'Boîte en perspective'],
      ['ombre-portee', 'Ombre portée'],
      ['matieres', 'Matières : mat, brillant, métal, verre']
    ])
  ])
];

export const allGuides: Guide[] = guideCategories.flatMap((c) => c.guides);
/** Modèles réellement disponibles (hors modèles en attente). */
export const readyGuides: Guide[] = allGuides.filter((g) => !g.pending);
export const guideById = (id: string) => allGuides.find((g) => g.id === id);
export const categoryOfGuide = (id: string) => guideCategories.find((c) => c.guides.some((g) => g.id === id));
const leafGroups = (gs: GuideGroup[]): GuideGroup[] => gs.flatMap((g) => (g.subgroups ? leafGroups(g.subgroups) : [g]));
/** Sous-dossier le plus précis contenant le modèle. */
export const groupOfGuide = (id: string) => leafGroups(guideCategories.flatMap((c) => c.groups)).find((gr) => gr.guides.some((g) => g.id === id));
