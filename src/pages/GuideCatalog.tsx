import { useEffect, useState } from 'react';
import { listCustomGuides, type CustomGuide } from '../lib/db';
import { BlobImg } from '../components/Thumb';
import { Link, useLocation } from 'react-router-dom';
import { guideCategories } from '../content/guides';
import { GuideCover } from '../components/GuideFigure';
import { useProgress } from '../lib/progress';
import { PageHeader } from '../components/ui';
import type { GuideGroup } from '../content/guides/types';

/** Sous-dossier repliable ; s'il contient d'autres dossiers, ils s'affichent dedans. */
function SubCat({ gr, letter, done }: { gr: GuideGroup; letter: string; done: Record<string, string> }) {
  const ready = gr.guides.filter((g) => !g.pending).length;
  return (
    <details className={gr.subgroups ? 'card sub-cat folder' : 'card sub-cat'} id={gr.id}>
      <summary>
        <span className="sub-cat-letter">{letter}</span>
        <b className="grow">{gr.title}</b>
        <span className="tiny">
          {ready}/{gr.guides.length} prêts
        </span>
      </summary>
      {gr.subgroups ? (
        <div className="sub-cat-inner">
          {gr.subgroups.map((sg, i) => (
            <SubCat key={sg.id} gr={sg} letter={String.fromCharCode(97 + i)} done={done} />
          ))}
        </div>
      ) : (
        <div className="guide-grid">
          {gr.guides.map((g) =>
            g.pending ? (
              <div key={g.id} className="guide-card pending-card" aria-disabled="true">
                <div className="guide-thumb pending-thumb">
                  <span>À venir</span>
                </div>
                <b>{g.short || g.title}</b>
              </div>
            ) : (
              <Link key={g.id} to={`/dessiner/${g.id}`} className="guide-card">
                <div className="guide-thumb">
                  <GuideCover g={g} />
                  {done[g.id] && <span className="done-badge">✓</span>}
                </div>
                <b>{g.short || g.title}</b>
                <span className="tiny">{g.steps.length} étapes</span>
              </Link>
            )
          )}
        </div>
      )}
    </details>
  );
}

export default function GuideCatalog() {
  const { p } = useProgress();
  const { hash } = useLocation();
  const [mine, setMine] = useState<CustomGuide[]>([]);
  useEffect(() => {
    listCustomGuides().then(setMine).catch(console.error);
  }, []);
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [hash]);

  return (
    <div className="page">
      <PageHeader title="Dessiner pas à pas" kicker="Dessins guidés">
        <p className="muted">Choisis un modèle et reproduis-le étape par étape. Tout est accessible : passe d’une étape à l’autre librement.</p>
        <div className="chips">
          <Link className="chip" to={{ pathname: '/dessiner', hash: 'perso' }} replace>
            ★ Mes modèles
          </Link>
          {guideCategories.map((c) => (
            <Link key={c.id} className="chip" to={{ pathname: '/dessiner', hash: c.id }} replace>
              {c.icon} {c.title}
            </Link>
          ))}
        </div>
      </PageHeader>

      <section id="perso" className="section">
        <h2>
          <span className="disc-icon inline" aria-hidden="true">
            ★
          </span>{' '}
          Mes modèles
        </h2>
        <p className="muted small">Crée tes propres pas à pas avec tes images (captures de tutoriels, photos). Ils restent sur ce téléphone.</p>
        <div className="guide-grid">
          {mine.map((g) => (
            <Link key={g.id} to={`/dessiner/perso/${g.id}`} className="guide-card">
              <div className="guide-thumb">
                <BlobImg blob={g.steps[g.steps.length - 1]?.image} alt="" className="photo-thumb" />
                {p.guides[`perso:${g.id}`] && <span className="done-badge">✓</span>}
              </div>
              <b>{g.title}</b>
              <span className="tiny">{g.steps.length} étapes · perso</span>
            </Link>
          ))}
          <Link to="/dessiner/perso/nouveau" className="guide-card add-card">
            <span className="plus">＋</span>
            <b>Créer un modèle</b>
            <span className="tiny">à partir de mes images</span>
          </Link>
        </div>
      </section>

      {guideCategories.map((c, ci) => (
        <section key={c.id} id={c.id} className="section">
          <h2>
            <span className="disc-icon inline" aria-hidden="true">
              {c.icon}
            </span>{' '}
            {ci + 1}. {c.title}
          </h2>
          <p className="muted small">{c.subtitle}</p>
          {c.groups.map((gr, gi) => (
            <SubCat key={gr.id} gr={gr} letter={String.fromCharCode(65 + gi)} done={p.guides} />
          ))}
        </section>
      ))}

      <Link to="/apprendre" className="card tools-link">
        <span>
          <b>Fiches théorie</b> — les explications détaillées (proportions, lumière, plis…) si tu veux comprendre le pourquoi.
        </span>
        <span className="btn ghost small">Ouvrir →</span>
      </Link>
    </div>
  );
}
