import type { ReactNode } from 'react';

export interface GuideStep {
  title: string;
  /** Astuce courte, facultative (affichée sous l'image). */
  tip?: string;
}

export interface Guide {
  id: string;
  title: string;
  /** Nom court affiché dans sa sous-catégorie (ex. « De face »). */
  short?: string;
  level: 'Facile' | 'Moyen' | 'Avancé';
  viewBox: string;
  /** Un calque par étape ; l'étape n affiche les calques 0..n. */
  layers: ReactNode[];
  /** Variante en images : une image par étape (chemins relatifs à public/). Remplace les calques. */
  images?: string[];
  /** Auteur des dessins, si ce n'est pas un schéma généré. */
  author?: string;
  steps: GuideStep[];
  /** Modèle en attente de planches photo : seul le titre est affiché. */
  pending?: boolean;
}

export interface GuideGroup {
  id: string;
  title: string;
  /** Tous les modèles du groupe (sous-groupes compris), à plat. */
  guides: Guide[];
  /** Sous-dossiers éventuels (ex. Femme → Yeux, Bouche…). */
  subgroups?: GuideGroup[];
}

export interface GuideCategory {
  id: string;
  title: string;
  subtitle: string;
  icon: string;
  groups: GuideGroup[];
  /** Tous les modèles de la catégorie, à plat. */
  guides: Guide[];
}
