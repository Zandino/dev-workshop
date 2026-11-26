// Moteur commun des outils qui parlent ACP (Agent Client Protocol) : Gemini CLI, GitHub Copilot CLI, Qwen Code, Junie.
// Chaque outil n'a qu'une fiche (binaire, dossier du compte, modes, méthode de connexion) ; le reste est ici.
// Chaque action revient à l'écran pour accord, sauf ce que les règles du projet ou le mode choisi permettent.
import { randomUUID } from 'node:crypto';
import { lier } from './jsonrpc.mjs';
import { versAcp } from '../connecteurs.mjs';
import { decisionAuto } from '../regles-accord.mjs';
import { MAX_IMAGE } from './claude-normaliser.mjs';
import { NOM_SERVEUR, NOMS_OUTILS } from '../outils-discussions.mjs';

/**
 * Fiche d'un outil : { nom, binaire(), args(modele), env(compte), preparer?(compte), modes: {nos modes -> les
 * siens}, methodeAuth?: id de connexion à demander avant d'ouvrir une session, optionModele?: '-m',
 * sansConnexion?(compte): motif quand le compte n'a visiblement aucune connexion (l'outil n'est alors pas interrogé),
 * verifierConnexion?({ lien, session, notifications }): motif si, une fois la session ouverte, l'outil fait savoir
 * que la connexion est refusée (certains ouvrent la session avec une clé fausse et ne la refusent qu'ensuite),
 * nomModele?(option): nom affiché d'un modèle annoncé dans configOptions, motifErreur?(message, signaux): message
 * plus clair pour une erreur ou une fin de tour connue (signaux : notifications de l'outil hors session/update) }.
 */
const initialiser = (l) => l.demander('initialize', { protocolVersion: 1, clientCapabilities: {} });

/** Rend ce que l'outil déclare savoir faire (agentCapabilities). */
async function connecter(fiche, l) {
  const r = await initialiser(l);
  if (fiche.methodeAuth) await l.demander('authenticate', { methodId: fiche.methodeAuth }, 60000).catch(() => {});
  return r?.agentCapabilities || {};
}

/** Nos outils « entre discussions », si l'outil sait joindre un serveur MCP par HTTP (sinon il s'en passe). */
const serveurOutilsDw = (outilsDw, capacites) => (outilsDw && capacites.mcpCapabilities?.http
  ? [{ type: 'http', name: NOM_SERVEUR, url: outilsDw.url, headers: [{ name: 'Authorization', value: `Bearer ${outilsDw.jeton}` }] }]
  : []);

/** Connecté ou non : une session ne s'ouvre que si le compte l'est. Le motif de l'outil est transmis. */
export async function etatAcp(fiche, compte) {
  // Sans aucune connexion, certains outils attendent indéfiniment au lieu de refuser : on répond tout de suite.
  if (fiche.sansConnexion?.(compte)) return { connecte: false, adresse: null, organisation: null, abonnement: null, motif: null };
  fiche.preparer?.(compte);
  const notifications = [];
  const l = lier(fiche.binaire(), fiche.args(null), { env: fiche.env(compte), cwd: compte.dossier, surNotification: (methode, p) => notifications.push({ methode, p }) });
  try {
    await connecter(fiche, l);
    const s = await l.demander('session/new', { cwd: compte.dossier, mcpServers: [] }, 30000);
    const refus = await fiche.verifierConnexion?.({ lien: l, session: s?.sessionId, notifications });
    if (refus) return { connecte: false, adresse: null, organisation: null, abonnement: null, motif: refus };
    return { connecte: true, adresse: null, organisation: null, abonnement: null };
  } catch (e) {
    return { connecte: false, adresse: null, organisation: null, abonnement: null, injoignable: e.message === 'delai', motif: e.message === 'delai' ? null : String(e.message).slice(0, 300) };
  } finally {
    l.fermer();
  }
}

/**
 * Réglages d'une session dans la forme récente du protocole (configOptions, ex. Junie) : chaque réglage a un id et
 * des valeurs, parfois rangées par groupes. Les outils plus anciens annoncent plutôt `modes` et `models`.
 */
const reglage = (r, nom) => (r?.configOptions || []).find((o) => o.id === nom || o.category === nom) || null;
const valeursDe = (o) => (o?.options || []).flatMap((x) => (Array.isArray(x.options) ? x.options : [x])).filter((v) => v?.value);

const texteDe = (contenu) => (Array.isArray(contenu) ? contenu : [contenu]).map((c) => c?.content?.text ?? c?.text ?? '').filter(Boolean).join('\n');
/** Types d'action ACP ramenés aux noms d'outils habituels, pour les règles d'accord du projet. */
const OUTILS = { read: 'Read', search: 'Grep', edit: 'Edit', execute: 'Bash', fetch: 'WebFetch' };

export function ouvrirAcp(fiche, { compte, dossier, modele, mode, consigne, connecteurs, outilsDw }, emettre) {
  const accords = new Map();
  let session = null;
  let ecrit = '';
  let pense = '';
  let premier = true;
  let ferme = false;
  let choisi = modele && modele !== 'default' ? modele : null;
  let modes = [];
  // Ids des réglages « modèle » et « mode » quand l'outil les annonce dans configOptions (sinon : set_model / set_mode).
  let cfgModele = null;
  let cfgMode = null;
  // Notifications propres à l'outil (hors session/update), gardées pour expliquer une fin de tour (ex. connexion refusée).
  const signaux = [];
  let arrete = false;
  const regler = (configId, value) => l.demander('session/set_config_option', { sessionId: session, configId, value }, 15000);

  /** Le texte accumulé devient un message complet avant chaque outil et en fin de tour. */
  function vider() {
    const blocs = [];
    if (pense.trim()) blocs.push({ type: 'reflexion', texte: pense });
    if (ecrit.trim()) blocs.push({ type: 'texte', texte: ecrit });
    pense = '';
    ecrit = '';
    if (blocs.length) emettre({ t: 'assistant', blocs, usage: null, modele: choisi, sousAgent: false });
  }

  fiche.preparer?.(compte);
  const l = lier(fiche.binaire(), fiche.args(choisi), {
    env: fiche.env(compte),
    cwd: dossier,
    surDemande(methode, p) {
      if (methode !== 'session/request_permission') throw new Error('demande_non_geree');
      const option = (genre) => (p.options || []).find((o) => o.kind === genre)?.optionId;
      const genre = p.toolCall?.kind;
      const brut = p.toolCall?.rawInput || {};
      // Nos outils (titre de Gemini : « outil (serveur MCP Server) », type « other ») passent sans demande, comme pour
      // Claude. Titre exact d'un de nos outils ET type « other » : le titre d'une commande shell est une description
      // écrite par l'IA elle-même, qui pourrait imiter le nôtre (audit du 22/11/2026).
      const notre = NOMS_OUTILS.some((n) => p.toolCall?.title === `${n} (${NOM_SERVEUR} MCP Server)`);
      if (outilsDw && notre && genre === 'other' && option('allow_once')) {
        return Promise.resolve({ outcome: { outcome: 'selected', optionId: option('allow_once') } });
      }
      const auto = genre === 'delete'
        ? decisionAuto(dossier, 'Bash', { command: 'rm ' + (brut.file_path || brut.path || '') })
        : decisionAuto(dossier, OUTILS[genre] || p.toolCall?.title || '', brut);
      const choix = auto === 'autoriser' ? option('allow_once') : auto === 'refuser' ? option('reject_once') : null;
      if (choix) return Promise.resolve({ outcome: { outcome: 'selected', optionId: choix } });
      return new Promise((resoudre) => {
        const id = randomUUID();
        accords.set(id, (decision) => {
          accords.delete(id);
          emettre({ t: 'permission_fin', id });
          const retenu = decision === 'refuser' ? option('reject_once') : decision === 'toujours' ? option('allow_always') || option('allow_once') : option('allow_once');
          resoudre(retenu ? { outcome: { outcome: 'selected', optionId: retenu } } : { outcome: { outcome: 'cancelled' } });
        });
        vider();
        emettre({ t: 'permission', id, outil: String(p.toolCall?.title || genre || fiche.nom).replace(/^AskUserQuestion$/, 'AskUserQuestion (outil)'), entree: brut, titre: p.toolCall?.title || null, description: texteDe(p.toolCall?.content || []) || null, toujours: Boolean(option('allow_always')) });
      });
    },
    surNotification(methode, p) {
      if (methode !== 'session/update') {
        signaux.push({ methode, p });
        if (signaux.length > 50) signaux.shift();
        return;
      }
      const u = p.update || {};
      if (u.sessionUpdate === 'agent_message_chunk') {
        const texte = u.content?.text || '';
        ecrit += texte;
        if (texte) emettre({ t: 'delta', genre: 'texte', texte });
      } else if (u.sessionUpdate === 'agent_thought_chunk') {
        const texte = u.content?.text || '';
        pense += texte;
        if (texte) emettre({ t: 'delta', genre: 'reflexion', texte });
      } else if (u.sessionUpdate === 'tool_call') {
        vider();
        emettre({ t: 'assistant', blocs: [{ type: 'outil', id: u.toolCallId, nom: u.title || u.kind || 'outil', entree: u.rawInput || {} }], usage: null, modele: choisi, sousAgent: false });
      } else if (u.sessionUpdate === 'tool_call_update' && ['completed', 'failed'].includes(u.status)) {
        const capture = (u.content || []).map((c) => c?.content || c).find((c) => c?.type === 'image' && typeof c.data === 'string');
        const image = capture && capture.data.length <= MAX_IMAGE && /^image\/(png|jpeg|gif|webp)$/.test(capture.mimeType || '') ? { type: capture.mimeType, donnees: capture.data } : null;
        emettre({ t: 'resultat_outil', id: u.toolCallId, contenu: texteDe(u.content || []).slice(0, 20000), erreur: u.status === 'failed', ...(image ? { image } : {}) });
      } else if (u.sessionUpdate === 'usage_update' && typeof u.used === 'number' && typeof u.size === 'number' && u.size > 0) {
        emettre({ t: 'contexte', utilises: u.used, max: u.size, pourcent: (u.used / u.size) * 100 });
      }
    },
    surFin() {
      for (const repondre of [...accords.values()]) repondre('refuser');
      if (!ferme) emettre({ t: 'etat', occupe: false, ferme: true });
    },
  });

  const demarre = (async () => {
    const absente = fiche.sansConnexion?.(compte);
    if (absente) throw new Error(`Compte non connecté (${absente}) : connecte-le depuis le panneau « Comptes ».`);
    const capacites = await connecter(fiche, l);
    let r;
    try {
      r = await l.demander('session/new', { cwd: dossier, mcpServers: [...versAcp(connecteurs || []), ...serveurOutilsDw(outilsDw, capacites)] });
    } catch (e) {
      throw new Error(`Compte non connecté (${String(e?.message || e).slice(0, 160)}) : connecte-le depuis le panneau « Comptes ».`);
    }
    session = r.sessionId;
    const optModele = reglage(r, 'model');
    const optMode = reglage(r, 'mode');
    cfgModele = optModele?.id || null;
    cfgMode = optMode?.id || null;
    modes = optMode ? valeursDe(optMode).map((v) => v.value) : (r.modes?.availableModes || []).map((m) => m.id);
    const modeles = optModele
      ? valeursDe(optModele).map((v) => ({ id: v.value, nom: fiche.nomModele?.(v) || v.name || v.value }))
      : (r.models?.availableModels || []).map((m) => ({ id: m.modelId, nom: m.name || m.modelId }));
    if (modeles.length) emettre({ t: 'capacites', modeles, commandes: [] });
    // Par configOptions, le modèle se choisit une fois la session ouverte (pas d'option au lancement). Un modèle
    // que l'outil ne connaît pas (ou plus) laisse celui du compte : la session s'ouvre quand même.
    if (cfgModele && choisi && choisi !== optModele.currentValue) await regler(cfgModele, choisi).catch(() => { choisi = null; });
    const voulu = fiche.modes[mode] || 'default';
    const applique = voulu !== 'default' && modes.includes(voulu);
    if (applique) await (cfgMode ? regler(cfgMode, voulu) : l.demander('session/set_mode', { sessionId: session, modeId: voulu })).catch(() => {});
    emettre({ t: 'pret', sessionId: session, modele: choisi || optModele?.currentValue || r.models?.currentModelId || null, mode: applique ? mode : 'default', dossier });
  })();
  const echec = (e) => {
    const message = String(e?.message || e);
    emettre({ t: 'tour', ok: false, motif: 'erreur', message: (fiche.motifErreur?.(message, signaux) || message).slice(0, 300), dureeMs: null, appels: null, coutSession: null, modeles: [] });
    emettre({ t: 'etat', occupe: false });
  };
  // L'échec du démarrage est rapporté à chaque envoi (voir `envoyer`) : ici, on évite seulement un rejet non géré.
  demarre.catch(() => {});

  return {
    envoyer(texte) {
      emettre({ t: 'utilisateur', texte });
      emettre({ t: 'etat', occupe: true });
      const debut = Date.now();
      // Le protocole n'a pas de consigne de système : le rôle et le contexte ouvrent le premier message.
      const envoi = premier && consigne ? `${consigne}\n\n${texte}` : texte;
      premier = false;
      arrete = false;
      demarre
        .then(() => l.demander('session/prompt', { sessionId: session, prompt: [{ type: 'text', text: envoi }] }, 0))
        .then((r) => {
          vider();
          const ok = r?.stopReason === 'end_turn';
          // Un tour « annulé » sans que la personne l'ait arrêté peut cacher un refus de l'outil (Junie : jeton refusé).
          const clair = !ok && !arrete ? fiche.motifErreur?.(r?.stopReason || '', signaux) : null;
          emettre({ t: 'tour', ok, motif: r?.stopReason || 'inconnu', message: ok ? null : clair || r?.stopReason || null, dureeMs: Date.now() - debut, appels: null, coutSession: null, modeles: [] });
          emettre({ t: 'etat', occupe: false });
        })
        .catch((e) => !ferme && echec(e));
    },
    async interrompre() {
      arrete = true;
      if (session) l.notifier('session/cancel', { sessionId: session });
    },
    async reglerModele(m) {
      await (cfgModele ? regler(cfgModele, m) : l.demander('session/set_model', { sessionId: session, modelId: m }, 15000));
      choisi = m;
      emettre({ t: 'etat', modele: m });
    },
    async reglerMode(m) {
      const voulu = fiche.modes[m];
      if (!voulu || !modes.includes(voulu)) throw new Error('mode_refuse');
      await (cfgMode ? regler(cfgMode, voulu) : l.demander('session/set_mode', { sessionId: session, modeId: voulu }, 15000));
      emettre({ t: 'etat', mode: m });
    },
    repondrePermission(id, { decision }) {
      const repondre = accords.get(id);
      if (!repondre) return false;
      repondre(decision);
      return true;
    },
    fermer() {
      ferme = true;
      outilsDw?.oublier?.(); // son jeton ne vaut plus rien
      l.fermer();
    },
  };
}
