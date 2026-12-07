import { useEffect, useRef, useState } from 'react';
import { PageHeader, Section } from '../components/ui';
import { exportBackup, importBackup, summary, type BackupSummary } from '../lib/backup';

export default function Backup() {
  const [info, setInfo] = useState<BackupSummary>();
  const [busy, setBusy] = useState('');
  const [file, setFile] = useState<File>();
  const [url, setUrl] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    summary().then(setInfo).catch(() => {});
  }, []);
  useEffect(() => () => {
    if (url) URL.revokeObjectURL(url);
  }, [url]);

  const prepare = async () => {
    setError('');
    setMsg('');
    setBusy('Préparation…');
    try {
      const f = await exportBackup((d, t) => setBusy(`Préparation… ${Math.round((d / t) * 100)} %`));
      setFile(f);
      setUrl(URL.createObjectURL(f));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Impossible de créer la sauvegarde.');
    } finally {
      setBusy('');
    }
  };

  const canShare = !!file && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });
  const share = async () => {
    if (!file) return;
    try {
      await navigator.share({ files: [file], title: 'Sauvegarde Draw Master' });
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setError('Partage impossible : utilise le bouton « Télécharger ».');
    }
  };

  const doImport = async (f?: File) => {
    if (!f) return;
    setError('');
    setMsg('');
    setBusy('Importation…');
    try {
      const r = await importBackup(f);
      setMsg(
        `Importé : ${r.poses} photo${r.poses > 1 ? 's' : ''} de modèles ajoutée${r.poses > 1 ? 's' : ''}, ${r.customGuides} modèle${r.customGuides > 1 ? 's' : ''} perso. L’app va se recharger…`
      );
      setTimeout(() => window.location.reload(), 1800);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Importation impossible.');
    } finally {
      setBusy('');
      if (input.current) input.current.value = '';
    }
  };

  return (
    <div className="page">
      <PageHeader title="Sauvegarde" kicker="Exporter / importer" back />
      <p className="muted">
        Tes photos de modèles et tes modèles perso sont enregistrés uniquement dans ce téléphone. Exporte-les régulièrement dans un fichier pour ne pas les perdre, ou pour les donner à quelqu’un.
      </p>

      <Section title="Exporter">
        <div className="card">
          {info && (
            <p className="tiny">
              {info.poses} photo{info.poses > 1 ? 's' : ''} de modèles · {info.customGuides} modèle{info.customGuides > 1 ? 's' : ''} perso
            </p>
          )}
          {!file ? (
            <button className="btn wide" onClick={prepare} disabled={!!busy}>
              {busy.startsWith('Prépa') ? busy : 'Créer le fichier de sauvegarde'}
            </button>
          ) : (
            <>
              <p>
                Fichier prêt : <b>{file.name}</b> ({(file.size / 1_048_576).toFixed(1)} Mo)
              </p>
              {canShare && (
                <button className="btn wide" onClick={share}>
                  Enregistrer dans Fichiers / partager
                </button>
              )}
              <a className={canShare ? 'btn ghost wide' : 'btn wide'} href={url} download={file.name}>
                Télécharger
              </a>
            </>
          )}
          <p className="tiny" style={{ marginTop: '.6rem' }}>
            C’est un fichier .zip : en l’ouvrant dans l’app Fichiers, tu retrouves tes photos dans des dossiers.
          </p>
        </div>
      </Section>

      <Section title="Importer">
        <div className="card">
          <p className="tiny">
            Ajoute le contenu d’une sauvegarde à cette app, sans rien effacer. Les photos déjà présentes ne sont pas dupliquées.
          </p>
          <input ref={input} type="file" accept=".zip,application/zip" hidden onChange={(e) => doImport(e.target.files?.[0])} />
          <button className="btn wide" onClick={() => input.current?.click()} disabled={!!busy}>
            {busy.startsWith('Impo') ? busy : 'Choisir un fichier de sauvegarde'}
          </button>
        </div>
      </Section>

      {msg && <p>{msg}</p>}
      {error && <p className="error">{error}</p>}
    </div>
  );
}
