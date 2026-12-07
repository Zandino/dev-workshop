// Redémarrer UNE discussion, sans redémarrer le serveur (demande du 07/12/2026 : « à chaque fois, je suis obligé de
// tout redémarrer » quand une discussion reste bloquée). Son IA est arrêtée et relancée ; la discussion garde son
// identifiant, son fil, sa mémoire, sa copie de travail et sa place dans la barre ; les autres discussions ne sont
// pas touchées. Ce qui était en cours (tour, demandes d'accord) s'arrête : c'est le but quand elle est bloquée.
// - Le Claude du serveur, avec sa propre session Claude Code (équipe jamais changée en route) : il reprend sa
//   session, avec tout son contexte (comme après un redémarrage du serveur, ou un rangement : demenager-session.mjs).
// - Sinon (plusieurs IA, autre compte, orchestre ou équipe changée) : la même équipe repart avec l'historique en
//   consigne (changerEquipe), et un compte supprimé depuis la quitte.
import { existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { session, changerEquipe, emetteurDe, rejouerAuxAbonnes } from './sessions.mjs';
import { dossierDeClaude } from './sessions-claude.mjs';
import { piloteAvecRelais } from './relais.mjs';
import { ouvrirOrchestre } from './orchestre.mjs';
import { compte, listerComptes } from './comptes.mjs';
import { preparerParticipants } from './salon.mjs';
import { oublierDemandes, remettreTours } from './entre-discussions.mjs';
import { oublierDemandesMemoire } from './memoire-discussion.mjs';
import { signaler } from './veille.mjs';

const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const existe = (id) => listerComptes().some((v) => v.id === id);

/** Claude Code finit d'écrire sa session après la fermeture : on attend que le fichier ne bouge plus (10 s au plus). */
async function fichierStable(fichier) {
  let avant = -2;
  for (let i = 0; i < 20; i += 1) {
    const taille = existsSync(fichier) ? statSync(fichier).size : -1;
    if (taille === avant) return;
    avant = taille;
    await pause(500);
  }
}

/** Demandes d'accord et questions de l'IA arrêtée : elles ne valent plus, elles quittent l'écran. */
function oublierAttentes(s) {
  for (const idDemande of [...s.attente]) s.emettre({ t: 'permission_fin', id: idDemande });
  s.attente.clear();
  oublierDemandes(s.id);
  oublierDemandesMemoire(s.id);
}

async function natif(s, c, sessionId, note) {
  const { mode, effort } = s.etat;
  const modele = s.etat.modele && s.etat.modele !== 'default' ? s.etat.modele : undefined; // il garde son modèle
  s.generation += 1; // l'ancien pilote ne parle plus ici, sa fermeture comprise
  s.pilote.fermer();
  oublierAttentes(s);
  if (s.etat.occupe) s.emettre({ t: 'etat', occupe: false });
  await fichierStable(path.join(dossierDeClaude(s.dossier), `${sessionId}.jsonl`));
  if (s.etat.ferme) return; // fermée entre-temps par la personne : rien à relancer
  const emettre = emetteurDe(s);
  s.pilote = s.orchestre
    ? ouvrirOrchestre({ session: s.id, compte: c, dossier: s.dossier, modele, mode, effort, reprise: sessionId, journal: () => s.journal, surRelais: (x) => { s.compte = x.id; } }, emettre)
    : piloteAvecRelais({ s, compte: c, dossier: s.dossier, modele, mode, effort, reprise: sessionId }, emettre);
  remettreTours(s);
  s.emettre(note);
  s.aSauver = true;
  rejouerAuxAbonnes(s);
  signaler();
}

function avecHistorique(s, c, note) {
  const modele = s.etat.modele && s.etat.modele !== 'default' ? s.etat.modele : undefined;
  const restants = (s.participantsComplets || []).filter((p) => existe(p.compte));
  const equipe = restants.length > 1
    ? { participants: preparerParticipants(restants), echanges: s.echanges }
    : s.participants ? { compte: compte(restants[0]?.compte || 'defaut') }
      : s.orchestre ? { orchestre: c, modele } : { compte: c, modele };
  changerEquipe(s.id, equipe, { note, redemarrage: true }); // en cas d'échec, l'équipe en place reste
}

/** Redémarre la discussion ouverte `id`. Refuse (code court) pendant un rangement ou un autre redémarrage. */
export async function redemarrerSession(id) {
  const s = session(id);
  if (s.demenagement) throw new Error('discussion_en_rangement');
  if (s.redemarrage) throw new Error('redemarrage_en_cours');
  s.redemarrage = true;
  try {
    const note = { t: 'info', code: 'discussion_redemarree', coupe: Boolean(s.etat.occupe) };
    // Compte supprimé depuis : le Claude du serveur reprend (comme à la reprise après un redémarrage du serveur).
    const c = s.compte ? (existe(s.compte) ? compte(s.compte) : compte('defaut')) : null;
    const sessionId = s.etat.sessionId;
    if (c?.defaut && c.id === s.compte && sessionId && !s.equipeChangee) await natif(s, c, sessionId, note);
    else avecHistorique(s, c, note);
  } finally {
    s.redemarrage = false;
  }
}
