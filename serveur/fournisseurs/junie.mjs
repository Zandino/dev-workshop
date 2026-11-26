// Fournisseur « Junie » (JetBrains) : pilote `junie --acp=true` par le moteur ACP commun (acp.mjs).
// Relevé sur Junie 4171.7 (27/11/2026) : réglages « model » et « mode » annoncés dans configOptions, serveur MCP par
// HTTP accepté, images acceptées. Connexion par jeton Junie (créé sur https://junie.jetbrains.com/cli) : la connexion
// par compte JetBrains renvoie vers une adresse locale du serveur (localhost), que le navigateur de la personne ne
// joint pas. Junie n'est pas un paquet du projet : le paquet npm suit avec des mois de retard et ne fait rien sous
// Windows ; on se sert de celui qu'a posé l'installateur officiel (PATH, sinon ~/.local/bin).
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { cleDe } from '../comptes.mjs';
import { reglesCommunes } from './regles.mjs';
import { etatAcp, ouvrirAcp } from './acp.mjs';

export const INSTALLER_JUNIE = 'curl -fsSL https://junie.jetbrains.com/install.sh | bash';
const NOMS = process.platform === 'win32' ? ['junie.exe', 'junie.cmd', 'junie'] : ['junie'];

/**
 * Commande qui lance Junie : [programme, arguments placés devant]. DEVWORKSHOP_JUNIE remplace l'outil (essais :
 * un script .mjs, lancé par Node). Rend null si Junie n'est pas installé.
 */
export function lancementJunie() {
  const force = process.env.DEVWORKSHOP_JUNIE;
  if (force) return force.endsWith('.mjs') ? [process.execPath, [force]] : [force, []];
  for (const dossier of (process.env.PATH || '').split(path.delimiter)) {
    for (const nom of NOMS) if (dossier && existsSync(path.join(dossier, nom))) return [path.join(dossier, nom), []];
  }
  const local = path.join(homedir(), '.local', 'bin', 'junie');
  return existsSync(local) ? [local, []] : null;
}

/** Dossier propre au compte : sans JUNIE_HOME, Junie écrit dans ~/.junie du serveur même si HOME change (relevé). */
const dossierJunie = (compte) => path.join(compte.dossier, '.junie');

export function envJunie(compte) {
  const cle = cleDe(compte.id);
  return { ...process.env, JUNIE_HOME: dossierJunie(compte), ...(cle ? { JUNIE_API_KEY: cle } : {}) };
}

/** Junie lit ses consignes générales dans <JUNIE_HOME>/AGENTS.md : on y range les règles communes. */
function poserRegles(compte) {
  const regles = reglesCommunes();
  if (!regles) return;
  mkdirSync(dossierJunie(compte), { recursive: true, mode: 0o700 });
  writeFileSync(path.join(dossierJunie(compte), 'AGENTS.md'), regles + '\n', { mode: 0o600 });
}

const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const REFUS = 'JetBrains refuse ce jeton Junie (jeton à recréer sur junie.jetbrains.com/cli)';
/** Junie a dit « pas de compte » (jeton refusé) parmi ces notifications. */
const aRefuse = (notes) => notes.some((n) => n.methode === '_auth/status_update' && n.p?.authStatus?.kind === 'none');

const FICHE = {
  nom: 'Junie',
  binaire: () => lancementJunie()?.[0] || 'junie',
  // Le modèle ne se donne pas au lancement : il se règle par configOptions une fois la session ouverte (acp.mjs).
  args: () => [...(lancementJunie()?.[1] || []), '--acp=true'],
  env: envJunie,
  preparer: poserRegles,
  sansConnexion(compte) {
    if (!lancementJunie()) return `Junie n'est pas installé sur le serveur : ${INSTALLER_JUNIE}`;
    return cleDe(compte.id) ? null : 'aucun jeton Junie';
  },
  /**
   * Junie ouvre la session même avec un jeton faux, et ne le contrôle qu'au premier message (relevé le 27/11/2026,
   * Junie 4171.7) : il annonce alors `_auth/status_update` avec `kind: "none"` (« Waiting for account or model ») et
   * finit le message en « cancelled » sans jeton consommé, ou par l'erreur « Authentication is required ». On envoie
   * donc un message très court et on attend ce refus 5 s au plus. Sans refus, le message est annulé aussitôt : avec un
   * bon jeton, la vérification peut coûter quelques jetons du modèle par défaut (le plus économique). Dans le doute
   * (pas de réponse), le compte passe pour connecté : un vrai refus se verra au premier message (motifErreur).
   */
  async verifierConnexion({ lien, session, notifications }) {
    if (!session) return null;
    let refuse = false;
    lien.demander('session/prompt', { sessionId: session, prompt: [{ type: 'text', text: 'Réponds seulement : ok' }] }, 0)
      .then((r) => { if (r?.stopReason === 'cancelled' && aRefuse(notifications)) refuse = true; })
      .catch((e) => { if (/authentication is required/i.test(e.message)) refuse = true; });
    const fin = Date.now() + 5000;
    while (Date.now() < fin && !refuse) {
      if (aRefuse(notifications)) refuse = true;
      else await pause(200);
    }
    if (!refuse) lien.notifier('session/cancel', { sessionId: session });
    return refuse ? REFUS : null;
  },
  nomModele(option) {
    const vrai = option?._meta?.jetbrains?.air?.modelDisplayName;
    return vrai && vrai !== option.name ? `${option.name} (${vrai})` : option?.name || option?.value;
  },
  motifErreur(message, signaux = []) {
    const refus = /authentication is required/i.test(message) || (message === 'cancelled' && aRefuse(signaux));
    return refus ? `${REFUS}, ou il manque : enregistre-le dans le panneau « Comptes ».` : null;
  },
  // Junie n'a que deux façons de travailler par le protocole : normale et plan. Les autres modes restent en manuel
  // (chaque action revient à l'écran pour accord).
  modes: { default: 'default', plan: 'plan' },
};

/**
 * Résultat de la vérification par empreinte du jeton (jamais le jeton lui-même) : la vérification envoie un message
 * (facturé avec un bon jeton), alors que l'état des comptes est demandé à chaque ouverture du panneau « Comptes » et
 * par le relais. Un jeton déjà jugé n'est donc plus éprouvé ; un nouveau jeton l'est. La mémoire part au redémarrage.
 */
const juges = new Map();
const empreinte = (cle) => createHash('sha256').update(cle).digest('hex');

export async function etatCompte(compte) {
  const absent = FICHE.sansConnexion(compte);
  if (absent) return { connecte: false, adresse: null, organisation: null, abonnement: null, motif: absent };
  const e = empreinte(cleDe(compte.id));
  if (juges.has(e)) return juges.get(e);
  const r = await etatAcp(FICHE, compte);
  if (!r.injoignable && (r.connecte || r.motif === REFUS)) juges.set(e, r);
  return r;
}
export const ouvrir = (options, emettre) => ouvrirAcp(FICHE, options, emettre);
