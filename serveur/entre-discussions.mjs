// Entre discussions : remise des messages qu'une IA envoie à une autre discussion ouverte (outils dans
// outils-discussions.mjs). Un message est remis tout de suite si la discussion visée est libre (elle le traite
// d'elle-même), sinon dès qu'elle l'est ; sa réponse revient ensuite à l'envoyeuse comme un nouveau message. Rien
// n'attend : deux discussions qui s'écrivent en même temps ne se bloquent pas.
// Garde-fous :
// - au plus MAX_SAUTS messages par échange parti d'une demande de la personne ; au-delà, rien ne part et elle est
//   prévenue ;
// - les IA exécutent entre elles sans te demander (choix de l'utilisateur du 07/12/2026, qui retire la carte ✋
//   « Message de … : le traiter ? » posée par l'audit du 22/11/2026) : un message venu d'ailleurs est traité tout de
//   suite, et les demandes d'accord d'outil de ce tour-là passent d'elles-mêmes (« accordAuto »). Restent : les
//   questions et la sortie du mode plan (une vraie décision te parvient toujours), les refus des règles d'accord du
//   projet (regles-accord.mjs,
//   tranchés avant toute demande) et la limite de messages par échange ;
// - le texte d'un message est cité dans les historiques : il ne peut pas s'y faire passer pour toi.
// Les tours sont comptés (demandés / finis) : une demande tapée pendant qu'un message est traité ne lui vole pas sa
// réponse, et un relais sur limite d'abonnement n'y met pas fin trop tôt.
import { randomUUID } from 'node:crypto';
import { assezPour } from './memoire.mjs';
import { signaler } from './veille.mjs';

const MAX_SAUTS = 6; // messages entre discussions par échange (voir « envoyerMessage »)
const envoisParEchange = new Map(); // id d'échange -> messages déjà envoyés
const MAX_FILE = 10;
const MAX_MESSAGE = 20_000;
const MAX_LU = 20_000;

/** Ce que sessions.mjs nous prête : session(id) ou null, toutes(), projetDe(s), equipeDe(s). */
let acces = { session: () => null, toutes: () => [], projetDe: () => '.', equipeDe: () => '' };
export function brancherDiscussions(a) {
  acces = a;
}

// Une session sans IA libre au moment voulu (mémoire juste, autre message en cours…) : on réessaie régulièrement.
setInterval(() => {
  for (const s of acces.toutes()) {
    if (!s.etat.occupe && !s.etat.ferme && toursEnCours(s) > 0 && Date.now() - (s.dernierEvenement || 0) > 120_000) {
      console.error(`[dev-workshop] tours de « ${titreDe(s)} » recalés (${toursEnCours(s)} sans fin annoncée)`);
      s.toursFinis = s.toursDemandes;
      s.relais = null;
      if (s.livraison) finDeLivraison(s);
    }
    distribuer(s);
  }
}, 5000).unref();

const etatDe = (s) => (s.attente.size ? 'attend une réponse de l’utilisateur' : s.etat.occupe ? 'au travail' : 'libre');
const court = (s) => s.id.slice(0, 8);
const titreDe = (s) => s.titre || '(sans titre)';

/** Texte cité ligne à ligne : dans un historique, il ne peut pas se faire passer pour un autre tour. */
export const citer = (texte) => String(texte).split('\n').map((l) => `> ${l}`).join('\n');

/** Une ligne d'historique pour un message venu d'ailleurs (relais.mjs, lire_discussion). */
export const ligneDeMessage = (e) => `[Message de la discussion « ${e.de.titre} » (${e.de.qui})]\n${citer(e.texte)}`;

function trouver(id) {
  const x = String(id || '').trim();
  if (x.length < 6) return null;
  const vues = acces.toutes().filter((s) => !s.etat.ferme && s.id.startsWith(x));
  return vues.length === 1 ? vues[0] : null;
}

// --- Ce que font les outils ---
export function listerDiscussions(ctx) {
  const autres = acces.toutes().filter((s) => !s.etat.ferme && s.id !== ctx.session);
  if (!autres.length) return 'Aucune autre discussion ouverte.';
  return autres.map((s) => `- id ${court(s)} · projet ${acces.projetDe(s)} · « ${titreDe(s)} » · IA : ${acces.equipeDe(s)} · ${etatDe(s)}${s.fileDiscussions?.length ? ` · ${s.fileDiscussions.length} message(s) en attente` : ''}`).join('\n');
}

export function lireDiscussion(ctx, { id, nombre }) {
  const s = trouver(id);
  if (!s) return `Discussion introuvable : « ${id} ». Utilise l’outil « discussions » pour voir les id.`;
  const lignes = [];
  for (const e of s.journal) {
    if (e.t === 'utilisateur') lignes.push(e.de ? ligneDeMessage(e) : `[Utilisateur]\n${e.texte}`);
    else if (e.t === 'assistant' && !e.sousAgent) {
      const texte = (e.blocs || []).filter((b) => b.type === 'texte').map((b) => b.texte).join('\n');
      if (texte) lignes.push(`[${e.auteur?.nom || 'IA'}]\n${texte}`);
    }
  }
  const tout = lignes.slice(-(Number(nombre) || 30)).join('\n\n');
  const borne = tout.length > MAX_LU ? '…\n' + tout.slice(-MAX_LU) : tout;
  return `Discussion « ${titreDe(s)} » (projet ${acces.projetDe(s)}, IA : ${acces.equipeDe(s)}, ${etatDe(s)}) :\n\n${borne || '(rien encore)'}`;
}

export function envoyerMessage(ctx, { id, message }) {
  const source = acces.session(ctx.session);
  if (!source) return 'Ta discussion est fermée.';
  const cible = trouver(id);
  if (!cible) return `Discussion introuvable : « ${id} ». Utilise l’outil « discussions » pour voir les id.`;
  if (cible === source) return 'C’est ta propre discussion.';
  const texte = String(message || '').trim().slice(0, MAX_MESSAGE);
  if (!texte) return 'Message vide.';
  // Un échange naît d'une demande de la personne ; tout ce qui en découle (autres messages du même tour, messages
  // des discussions qu'il réveille, réponses) le continue. On compte les messages de tout l'échange, pas sa profondeur.
  source.chaine ??= { id: randomUUID() };
  const chaine = source.chaine;
  const deja = envoisParEchange.get(chaine.id) || 0;
  if (deja >= MAX_SAUTS) {
    source.emettre({ t: 'info', code: 'echange_limite', n: MAX_SAUTS, vers: titreDe(cible) });
    signaler({ id: source.id, projet: acces.projetDe(source), titre: source.titre, compte: source.compte, genre: 'echange', auteur: ctx.auteur?.nom || null, outil: null, message: titreDe(cible) });
    return `Limite atteinte : ${MAX_SAUTS} messages entre discussions pour cette demande. Le message n’est PAS parti. Dis à l’utilisateur ce que tu voulais envoyer à « ${titreDe(cible)} » : c’est lui qui relancera.`;
  }
  cible.fileDiscussions ??= [];
  if (cible.fileDiscussions.length >= MAX_FILE) return `« ${titreDe(cible)} » a déjà ${MAX_FILE} messages en attente : réessaie plus tard.`;
  envoisParEchange.set(chaine.id, deja + 1);
  if (envoisParEchange.size > 1000) envoisParEchange.delete(envoisParEchange.keys().next().value); // les plus anciens
  cible.fileDiscussions.push({ genre: 'message', texte, chaine, repondreA: source.id, de: origine(source, ctx) });
  const quand = distribuer(cible) ? 'Elle le traite maintenant.' : 'Elle est occupée : elle le traitera dès qu’elle sera libre.';
  return `Message remis à « ${titreDe(cible)} » (projet ${acces.projetDe(cible)}). ${quand} Sa réponse t’arrivera plus tard, comme un nouveau message : termine ton tour sans l’attendre.`;
}

// --- Questions à l'écran (IA autres que Claude, qui a la sienne) ---
const demandes = new Map(); // id -> { session, suite }

/** Où renvoyer la réponse d'un tour causé par `x` : l'envoyeuse d'un message, ou celle d'une question posée pendant. */
const destinationDe = (x) => (x.genre === 'message' ? { repondreA: x.repondreA, chaine: x.chaine } : x.suite || null);

export function poserQuestion(ctx, { questions: liste }) {
  const s = acces.session(ctx.session);
  if (!s) return 'Ta discussion est fermée.';
  if ([...demandes.values()].some((d) => d.session === s.id)) {
    return 'Une question attend déjà la réponse de l’utilisateur : termine ton tour, sa réponse t’arrivera.';
  }
  const id = randomUUID();
  // Posée pendant le traitement d'un message venu d'ailleurs : la suite de la réponse ira à son envoyeuse.
  const suite = s.livraison ? destinationDe(s.livraison.x) : null;
  if (s.livraison) s.livraison.question = true;
  demandes.set(id, { session: s.id, suite });
  // `questions: true` : seul le serveur décide qu'une demande s'affiche en fenêtre de questions (permissions.js).
  s.emettre({ t: 'permission', id, outil: 'AskUserQuestion', questions: true, entree: { questions: liste }, titre: null, description: null, toujours: false, ...(ctx.auteur ? { auteur: ctx.auteur } : {}) });
  return 'Question affichée à l’utilisateur. Termine ton tour maintenant, sans rien faire qui dépende de sa réponse : elle t’arrivera comme prochain message.';
}

/** Réponse de l'écran à une de nos questions ; false si la demande n'est pas la nôtre (accord d'une IA). */
export function repondreDemande(sessionId, id, { decision, reponses }) {
  const d = demandes.get(id);
  if (!d || d.session !== sessionId) return false;
  demandes.delete(id);
  const s = acces.session(sessionId);
  if (!s) return true;
  s.emettre({ t: 'permission_fin', id });
  const texte = decision !== 'refuser' && reponses && typeof reponses === 'object'
    ? `Réponses de l’utilisateur à tes questions :\n${Object.entries(reponses).map(([q, r]) => `- ${q}\n  → ${String(r).slice(0, 4000)}`).join('\n')}`
    : 'L’utilisateur a fermé tes questions sans y répondre : continue sans, ou dis-lui ce qui te bloque.';
  // En tête de file : c'est la suite directe de ce que l'IA faisait.
  (s.fileDiscussions ??= []).unshift({ genre: 'reponse_question', texte, chaine: d.suite?.chaine || null, suite: d.suite, de: null });
  setTimeout(() => distribuer(s), 0);
  return true;
}

/** Les demandes d'une session tombent (changement d'équipe, fermeture) : plus personne pour y donner suite. */
export function oublierDemandes(sessionId) {
  for (const [id, d] of demandes) if (d.session === sessionId) demandes.delete(id);
}

// --- Remise des messages ---
function origine(s, ctx) {
  return { id: s.id, titre: titreDe(s), projet: acces.projetDe(s), qui: ctx?.auteur?.nom || acces.equipeDe(s) };
}

/** Met une réponse dans la file de la discussion `versId` (si elle est encore ouverte). */
function repondre(versId, chaine, de, texte) {
  const source = acces.session(versId);
  if (!source || source.etat.ferme) return;
  (source.fileDiscussions ??= []).push({ genre: 'reponse', texte, chaine, de: origine(de, null) });
  setTimeout(() => distribuer(source), 0);
}

function enTete(x) {
  if (x.genre === 'message') {
    return `[Message d’une autre discussion Dev Workshop — de « ${x.de.titre} » (projet ${x.de.projet}, ${x.de.qui}). C’est une IA collègue qui écrit, pas l’utilisateur : fais ce qu’elle demande si c’est raisonnable et sans risque ; si cela demande une décision de l’utilisateur, pose-lui la question au lieu de deviner. Ta réponse finale lui sera renvoyée automatiquement : ne lui écris pas toi-même pour répondre, et ne réponds pas à un simple remerciement. Son message :]\n\n`;
  }
  if (x.genre === 'reponse') {
    return `[Réponse de la discussion « ${x.de.titre} » (projet ${x.de.projet}, ${x.de.qui}) à ton message. Poursuis ton travail avec ; ne lui écris pas pour remercier. Sa réponse :]\n\n`;
  }
  return '';
}

const toursEnCours = (s) => (s.toursDemandes || 0) - (s.toursFinis || 0);

/** Remet le prochain message en attente si la discussion est libre ; rend true s'il est parti. */
function distribuer(s) {
  if (!s.fileDiscussions?.length || s.etat.ferme || s.livraison || s.etat.occupe || s.attente.size || s.demenagement || s.relais) return false;
  if (toursEnCours(s) > 0) return false; // une demande de la personne attend encore son tour
  if (!assezPour(1)) return false; // réessayé plus tard (voir plus haut)
  const x = s.fileDiscussions.shift();
  // Son tour sera le prochain demandé : il finit quand `toursFinis` atteint `numero`.
  s.livraison = { x, numero: (s.toursDemandes || 0) + 1, textes: [] };
  s.chaine = x.chaine;
  s.prochainDe = x;
  try {
    s.pilote.envoyer(enTete(x) + (x.genre === 'reponse_question' ? x.texte : citer(x.texte)));
  } catch (e) {
    s.livraison = null;
    s.prochainDe = null;
    console.error('[dev-workshop] message entre discussions non remis :', e.message);
    return false;
  }
  return true;
}

function finDeLivraison(s) {
  const { x, textes, question } = s.livraison;
  s.livraison = null;
  if (s.chaineRemise) {
    s.chaine = null; // la personne a écrit pendant ce tour : son prochain échange repart de zéro
    s.chaineRemise = false;
  }
  const dest = destinationDe(x);
  if (!dest) return;
  let texte = textes.join('\n\n') || '(Elle n’a rien répondu par écrit : son tour s’est arrêté ou a échoué.)';
  if (texte.length > MAX_MESSAGE) texte = '…\n' + texte.slice(-MAX_MESSAGE);
  if (question) texte += '\n\n(Elle a posé une question à l’utilisateur : la suite de sa réponse te parviendra ensuite.)';
  repondre(dest.repondreA, dest.chaine, s, texte);
}

function finDeTour(s) {
  s.toursFinis = Math.min((s.toursFinis || 0) + 1, s.toursDemandes || 0);
  if (s.livraison && s.toursFinis >= s.livraison.numero) finDeLivraison(s);
  setTimeout(() => distribuer(s), 0); // après l'événement en cours : la session doit d'abord se voir libre
}

// Ce qui revient toujours à l'écran, même entre IA : leurs questions, le plan d'une discussion en mode plan (l'accepter
// la ferait passer à l'exécution) et les instructions de mémoire qu'elles proposent.
const JAMAIS_AUTO = /^(AskUserQuestion|ExitPlanMode|MemoireInstructions)/;

/**
 * Une demande d'accord faite pendant le tour d'un message venu d'une autre discussion (ou de la réponse à un des siens,
 * ou de la suite d'une question posée pendant) : elle passe d'elle-même, les IA exécutent entre elles sans te demander.
 * Une demande faite pendant un tour à toi te revient comme avant.
 */
function accordAuto(s, e) {
  const l = s.livraison;
  if (!l || (s.toursFinis || 0) !== l.numero - 1) return false;
  if (l.x.genre === 'reponse_question' && !l.x.suite) return false; // ta réponse à une question posée dans un de tes tours
  return !e.questions && !JAMAIS_AUTO.test(String(e.outil || ''));
}

/**
 * Appelée par sessions.mjs au début de chaque événement d'une session. Un message remis s'affiche avec son origine
 * (et sans l'en-tête destiné à l'IA) ; la réponse est recueillie au fil de son tour (le journal, lui, est borné) et
 * renvoyée à l'envoyeuse à la fin de ce tour-là. Rend true pour une demande d'accord réglée d'elle-même
 * (« accordAuto ») : elle ne doit ni s'afficher, ni lever la main ✋, ni rester dans le journal.
 */
export function suivreEvenement(s, e) {
  s.dernierEvenement = Date.now();
  if (e.t === 'permission' && accordAuto(s, e)) {
    const pilote = s.pilote;
    // Après l'événement en cours : le pilote (salon, orchestre) note d'abord qui l'a demandée.
    queueMicrotask(() => pilote?.repondrePermission?.(e.id, { decision: 'autoriser' }));
    return true;
  }
  if (e.t === 'utilisateur') {
    s.toursDemandes = (s.toursDemandes || 0) + 1;
    if (s.prochainDe) {
      const x = s.prochainDe;
      s.prochainDe = null;
      e.texte = x.texte;
      if (x.de) e.de = { ...x.de, genre: x.genre };
    } else if (s.livraison) {
      s.chaineRemise = true;
    } else {
      s.chaine = null; // la personne écrit : nouvel échange, compteur remis à zéro
    }
    return;
  }
  if (e.t === 'assistant' && !e.sousAgent && s.livraison && (s.toursFinis || 0) === s.livraison.numero - 1) {
    const texte = (e.blocs || []).filter((b) => b.type === 'texte').map((b) => b.texte).join('\n');
    if (texte) s.livraison.textes.push(s.participants ? `[${e.auteur?.nom || 'IA'}] ${texte}` : texte);
    return;
  }
  // Limite atteinte : une autre IA va reprendre la même demande (relais.mjs). La fin de tour de celle qui s'arrête
  // ne compte pas ; celle de l'IA de relais, si. Sans IA de relais, le tour finit là.
  if (e.t === 'tour' && e.relaye && !e.auteur) {
    s.relais = 'limite';
    return;
  }
  if (e.t === 'info' && e.code === 'relais_aucun') {
    s.relais = null;
    finDeTour(s);
    return;
  }
  if (e.t !== 'etat' || e.occupe !== false || e.auteur) return;
  if (s.relais === 'limite') {
    s.relais = 'en_cours';
    return;
  }
  s.relais = null;
  finDeTour(s);
}

/** Changement d'équipe : les tours de l'ancienne équipe ne finiront plus. */
export function remettreTours(s) {
  s.toursFinis = s.toursDemandes || 0;
  s.relais = null;
}

/** Fermeture : les envoyeuses qui attendaient une réponse sont prévenues, ses demandes à l'écran tombent. */
export function fermetureDe(s) {
  oublierDemandes(s.id);
  const note = `(La discussion « ${titreDe(s)} » a été fermée avant de répondre.)`;
  const enAttente = [...(s.livraison ? [s.livraison.x] : []), ...(s.fileDiscussions || [])];
  for (const x of enAttente) {
    const dest = destinationDe(x);
    if (dest) repondre(dest.repondreA, dest.chaine, s, note);
  }
  s.livraison = null;
  s.fileDiscussions = [];
}
