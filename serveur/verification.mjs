// Vérification en fin de tour (« fermer la boucle ») : quand l'IA d'une discussion finit un tour où des fichiers ont
// changé, Dev Workshop regarde lui-même si rien d'évident n'est cassé, au lieu d'attendre que la personne le
// constate : la page d'essai se charge-t-elle, sans erreur JavaScript ni requête en échec ? (et, au niveau
// « complet », la commande d'essais que la personne a donnée passe-t-elle ?). En cas de problème, l'IA reçoit le
// rapport et corrige, au plus N fois par demande de la personne ; sinon, le fil montre « vérifié », avec la capture.
// Prudences (deux saturations de mémoire le 21 et le 26/11/2026) :
//   - une seule vérification à la fois sur tout le serveur, avec un contrôle de mémoire et des délais ;
//   - par défaut (« léger »), on ne fait que charger la page : jamais d'essais devinés (npm test, tsc…), seulement
//     la commande d'essais réglée par la personne, au niveau « complet » ;
//   - un serveur de développement ne part de lui-même qu'avec la commande déjà acceptée par la personne, et
//     seulement si la méthode le permet (« auto ») ;
//   - discussions à une seule IA pour l'instant (pas le salon ni l'orchestre) ; rien n'est envoyé à l'IA pendant
//     qu'un accord attend la personne, ou si elle a écrit entre-temps.
import { execFile, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { projetDuDossier } from './securite.mjs';
import { methodeDuDossier, commandesDuDossier } from './methode.mjs';
import { assezPour } from './memoire.mjs';
import { environnementDe, demarrerEnvironnement, attendrePret, adresseLocale } from './environnements.mjs';
import { verifierPages, chromium } from './navigateur.mjs';

const executer = promisify(execFile);
const MEMOIRE_PAGES = 400 * 1024 * 1024;
const MEMOIRE_ESSAIS = 1024 * 1024 * 1024;
const DELAI_ESSAIS_MS = 10 * 60_000;
const ECRITURE = /^(Edit|Write|MultiEdit|NotebookEdit|Patch|apply_patch|edit|write|str_replace_based_edit_tool)$/i;
export const MARQUE = '[Vérification automatique de Dev Workshop]';

// Une vérification à la fois sur tout le serveur : les suivantes attendent leur tour.
let file = Promise.resolve();
const aLaSuite = (f) => {
  const r = file.then(f, f);
  file = r.catch(() => {});
  return r;
};

const diffuser = (s, e) => {
  for (const envoyer of s.abonnes) envoyer({ ...e, session: s.id });
};

/** Empreinte de l'état des fichiers (Git : statut et différences), pour savoir si un tour a changé quelque chose. */
async function empreinte(dossier) {
  try {
    const opts = { cwd: dossier, timeout: 20_000, maxBuffer: 32 * 1024 * 1024 };
    const statut = (await executer('git', ['status', '--porcelain', '-uall'], opts)).stdout;
    const diff = (await executer('git', ['diff', 'HEAD'], opts)).stdout;
    const tete = (await executer('git', ['rev-parse', 'HEAD'], opts)).stdout;
    return createHash('sha256').update(tete).update(statut).update(diff).digest('hex');
  } catch {
    return null; // pas un dépôt Git : on se fie aux outils d'écriture vus pendant le tour
  }
}

/** Les preuves (captures, vidéo) restent dans le dossier de la discussion, hors du suivi Git. */
async function dossierPreuves(dossier) {
  const d = path.join(dossier, '.devworkshop', 'preuves');
  mkdirSync(d, { recursive: true });
  try {
    // Une copie de travail partage l'exclusion du dépôt principal (dossier Git commun).
    const commun = (await executer('git', ['rev-parse', '--git-common-dir'], { cwd: dossier, timeout: 10_000 })).stdout.trim();
    const fichier = path.join(path.resolve(dossier, commun), 'info', 'exclude');
    const actuel = existsSync(fichier) ? readFileSync(fichier, 'utf8') : '';
    if (!actuel.includes('.devworkshop/preuves/')) {
      mkdirSync(path.dirname(fichier), { recursive: true });
      appendFileSync(fichier, `${actuel && !actuel.endsWith('\n') ? '\n' : ''}.devworkshop/preuves/\n`);
    }
  } catch { /* pas un dépôt Git : rien à exclure */ }
  return d;
}

/** Lance la commande d'essais de la personne ; rend { ok, code, extrait } (fin de la sortie). */
function lancerEssais(commande, dossier) {
  return new Promise((ok) => {
    let sortie = '';
    const p = spawn(commande, { cwd: dossier, shell: true, detached: process.platform !== 'win32', stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, CI: '1', FORCE_COLOR: '0', NO_COLOR: '1' } });
    const noter = (d) => { sortie = (sortie + d).slice(-20_000); };
    p.stdout.on('data', noter);
    p.stderr.on('data', noter);
    const tuer = () => { try { process.kill(process.platform === 'win32' ? p.pid : -p.pid, 'SIGKILL'); } catch { /* parti */ } };
    const minuterie = setTimeout(() => { noter(`\n[Dev Workshop] essais arrêtés après ${DELAI_ESSAIS_MS / 60000} min.\n`); tuer(); }, DELAI_ESSAIS_MS);
    p.on('exit', (code) => { clearTimeout(minuterie); tuer(); ok({ ok: code === 0, code, extrait: sortie.slice(-4000) }); });
    p.on('error', (e) => { clearTimeout(minuterie); ok({ ok: false, code: null, extrait: e.message }); });
  });
}

/** L'adresse locale de l'environnement de la discussion, prêt (démarré au besoin si la méthode le permet), ou null. */
async function environnementPret(s, methode) {
  let v = environnementDe(s.id);
  if (v?.statut === 'pret') return adresseLocale(s.id);
  if (!v) {
    const dev = commandesDuDossier(s.dossier).dev;
    if (methode.environnement !== 'auto' || !dev) return null;
    try {
      await demarrerEnvironnement(s.id, { dossier: s.dossier, commande: dev, max: methode.maxEnvironnements, arretMinutes: methode.arretMinutes, surChangement: (x) => diffuser(s, { t: 'environnement', ...x }) });
    } catch {
      return null;
    }
  }
  v = await attendrePret(s.id);
  return v ? adresseLocale(s.id) : null;
}

/** Le rapport pour l'IA : court, factuel, avec ce qu'il faut pour corriger. */
function rapport(r, n, max) {
  const lignes = [`${MARQUE} Après ton dernier tour, j'ai vérifié le projet et quelque chose ne va pas :`];
  if (r.essais && !r.essais.ok) lignes.push('', `Essais (« ${r.essais.commande} ») en échec (code ${r.essais.code}). Fin de la sortie :`, '```', r.essais.extrait.trim(), '```');
  for (const p of r.pages || []) if (p.erreurs.length) lignes.push('', `Page ${p.chemin} (statut ${p.statut ?? '?'}) :`, ...p.erreurs.map((e) => `- ${e}`));
  lignes.push('', `Corrige ces problèmes, puis termine ton tour (correction automatique ${n}/${max}). Si un problème n'a rien à voir avec ton travail, dis-le simplement au lieu de le corriger.`);
  return lignes.join('\n');
}

/** Vérifie la discussion `s` (tour fini avec des changements). */
async function verifier(s, methode) {
  if (s.etat.ferme) return;
  const commandes = commandesDuDossier(s.dossier);
  const veutEssais = methode.verification === 'complet' && commandes.tests;
  const r = { ok: true, pages: [], essais: null, image: null, video: null };
  // Rien à faire (pas d'essais réglés, pas d'environnement qui tourne ni qui puisse partir seul) : rien à montrer non
  // plus. Avec les défauts (environnement sur demande), c'est le cas tant que la personne n'en a pas lancé un.
  const env = environnementDe(s.id);
  const pagesPossibles = env?.statut === 'pret' || env?.statut === 'demarrage' || (methode.environnement === 'auto' && commandes.dev);
  if (!veutEssais && !pagesPossibles) return;
  diffuser(s, { t: 'verification', statut: 'en_cours' });

  if (veutEssais) {
    if (!assezPour(0, MEMOIRE_ESSAIS)) r.sauts = ['memoire_essais'];
    else {
      r.essais = { commande: commandes.tests, ...(await lancerEssais(commandes.tests, s.dossier)) };
      if (!r.essais.ok) r.ok = false;
    }
  }

  const base = await environnementPret(s, methode);
  if (base && chromium()) {
    if (!assezPour(0, MEMOIRE_PAGES)) (r.sauts ??= []).push('memoire_pages');
    else {
      const preuves = methode.preuves === 'rien' ? null : await dossierPreuves(s.dossier);
      const horodatage = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const video = methode.preuves === 'video' ? path.join(preuves, `verification-${horodatage}.webm`) : null;
      try {
        const v = await verifierPages(methode.pages.map((p) => base + p), { video });
        r.pages = v.pages.map((p, i) => ({ chemin: methode.pages[i], statut: p.statut, titre: p.titre, erreurs: p.erreurs }));
        if (r.pages.some((p) => p.erreurs.length || (p.statut && p.statut >= 400))) r.ok = false;
        const capture = v.pages.find((p) => p.capture)?.capture;
        if (capture && preuves) {
          writeFileSync(path.join(preuves, `verification-${horodatage}.png`), Buffer.from(capture, 'base64'));
          r.image = { type: 'image/png', donnees: capture };
        }
        if (v.video) r.video = path.relative(s.dossier, v.video);
      } catch (e) {
        (r.sauts ??= []).push(`navigateur : ${e.message}`.slice(0, 120));
      }
    }
  } else if (!base) (r.sauts ??= []).push(methode.environnement === 'auto' && !commandes.dev ? 'pas_de_commande' : 'pas_d_environnement');
  else (r.sauts ??= []).push('navigateur_absent');

  const rien = !r.essais && !r.pages.length;
  if (rien && !r.sauts?.length) return diffuser(s, { t: 'verification', statut: 'fin' });
  const evenement = { t: 'verification', statut: rien ? 'rien' : r.ok ? 'ok' : 'probleme', pages: r.pages, essais: r.essais && { commande: r.essais.commande, ok: r.essais.ok, code: r.essais.code, extrait: r.essais.ok ? '' : r.essais.extrait.slice(-1500) }, sauts: r.sauts || [], video: r.video };
  if (r.image) evenement.image = r.image;
  if (s.etat.ferme) return;
  s.emettre(evenement);

  // Correction automatique : seulement si rien n'a bougé depuis (la personne n'a pas écrit, aucun accord n'attend).
  const v = s.verif;
  if (r.ok || rien || !v || v.corrections >= methode.corrections) return;
  if (s.etat.occupe || s.attente.size || s.livraison || s.demenagement || v.depuis !== s.toursDemandes) return;
  v.corrections += 1;
  const texte = rapport(r, v.corrections, methode.corrections);
  s.prochainDe = { texte, genre: 'verification', de: { titre: 'Vérification automatique', projet: projetDuDossier(s.dossier), qui: 'Dev Workshop' } };
  s.pilote.envoyer(texte);
}

/**
 * Suivi des événements d'une discussion (appelé par sessions.mjs pour chacun) : début de tour (empreinte des
 * fichiers), outils d'écriture vus, fin de tour (vérification si des fichiers ont changé).
 */
export function suivreVerification(s, e) {
  if (s.participants || s.orchestre) return; // une seule IA pour l'instant
  if (e.t === 'utilisateur') {
    s.verif ??= { corrections: 0 };
    // Une demande de la personne (pas un message injecté, ni d'une autre discussion) : compteur remis à zéro.
    if (!e.de) s.verif.corrections = 0;
    s.verif.avant = empreinte(s.dossier);
    s.verif.ecritures = false;
    return;
  }
  if (e.t === 'assistant' && s.verif && (e.blocs || []).some((b) => b.type === 'outil' && ECRITURE.test(String(b.nom || '')))) {
    s.verif.ecritures = true;
    return;
  }
  if (e.t !== 'tour' || e.auteur || e.sousAgent || e.limite || !s.verif?.avant) return;
  if (!e.ok) { s.verif.avant = null; return; } // tour arrêté ou en échec : la personne reprend la main
  const v = s.verif;
  const avant = v.avant;
  v.avant = null;
  v.depuis = s.toursDemandes; // si la personne écrit pendant la vérification, on n'enverra rien
  const methode = methodeDuDossier(s.dossier);
  if (methode.verification === 'aucun') return;
  aLaSuite(async () => {
    const [a, b] = [await avant, await empreinte(s.dossier)];
    const change = a === null || b === null ? v.ecritures : a !== b;
    if (!change) return;
    await verifier(s, methode);
  }).catch((err) => console.error('[dev-workshop] vérification en échec :', err.message));
}
