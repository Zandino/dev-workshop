// Ordres du canal pour la « Méthode de travail » (methode.mjs) : réglages, copies de travail par discussion
// (copies.mjs), environnements d'essai (environnements.mjs), vérification en fin de tour (verification.mjs).
import path from 'node:path';
import { existsSync } from 'node:fs';
import { resoudreProjet, RACINE_PROJETS } from './securite.mjs';
import { vueMethode, enregistrerServeur, enregistrerProjet, methodeDuDossier, commandesDuDossier, lireProjet } from './methode.mjs';
import { detecterCommande, demarrerEnvironnement, arreterEnvironnement, environnementDe } from './environnements.mjs';
import { creerCopie, decrireCopie, copieDuChemin, etatCopie, ramenerCopie, supprimerCopie, copiesDuProjet, DOSSIER_COPIES } from './copies.mjs';
import { session, fermerSession, occupantsDu, diffuser } from './sessions.mjs';

const nomProjet = (dossier) => path.relative(RACINE_PROJETS, dossier).split(path.sep)[0];

/** Retient la commande de développement acceptée par la personne pour le projet (seule à pouvoir repartir seule). */
function retenirCommande(dossier, dev) {
  const nom = nomProjet(dossier);
  const p = lireProjet(nom);
  if (p.commandes.dev === dev) return;
  enregistrerProjet(nom, { reglages: p.reglages, commandes: { ...p.commandes, dev } });
}

/**
 * Lance l'environnement d'une discussion avec `commande` (déjà acceptée), et tient ses écrans au courant. Rend sa vue.
 * Utilisé par l'ordre env_demarrer et par la vérification en fin de tour (commande retenue seulement).
 */
export function lancerEnvironnement(s, commande) {
  const m = methodeDuDossier(s.dossier);
  if (m.environnement === 'non') throw new Error('environnement_desactive');
  return demarrerEnvironnement(s.id, {
    dossier: s.dossier, commande, max: m.maxEnvironnements, arretMinutes: m.arretMinutes,
    surChangement: (v) => diffuser(s, { t: 'environnement', ...v }),
  });
}

/**
 * Dossier où travaillera une nouvelle discussion du projet. Selon la méthode : le projet lui-même, ou une copie de
 * travail neuve (« toujours », ou « plusieurs » quand une autre discussion avec outils travaille déjà dans le projet).
 * Une copie impossible (pas un dépôt Git, Git en échec) n'empêche jamais d'ouvrir : on travaille dans le projet.
 */
export async function dossierDeTravail(dossierProjet, { titre, avecOutils }) {
  const sans = { dossier: dossierProjet, copie: null };
  const regle = methodeDuDossier(dossierProjet).copies;
  if (!avecOutils || regle === 'jamais') return sans;
  if (regle === 'plusieurs' && occupantsDu(dossierProjet) === 0) return sans;
  try {
    const copie = await creerCopie(dossierProjet, titre);
    return copie ? { dossier: copie.chemin, copie } : sans;
  } catch (e) {
    console.error('[dev-workshop] copie de travail impossible :', e.message);
    return sans;
  }
}

/** Discussion enregistrée d'une copie, rouverte : sa copie si elle existe encore (sinon, null : le projet). */
export async function copieDeReprise(dossierProjet, nom) {
  if (typeof nom !== 'string') return null;
  const chemin = path.join(dossierProjet, DOSSIER_COPIES, nom);
  return copieDuChemin(chemin) ? decrireCopie(chemin) : null;
}

/** Ce que le fil montre à l'ouverture d'une discussion dans une copie : où elle travaille, et d'où elle part. */
export const infoCopie = (copie) => ({ t: 'info', code: 'copie', branche: copie.branche, base: copie.base || '?', principale: copie.principale || '?', dossier: path.relative(RACINE_PROJETS, copie.chemin) });

export function ordresMethode(envoyer) {
  const vue = (projet) => envoyer({ t: 'methode', ...vueMethode(projet || null) });
  const copieDe = (id) => {
    const s = session(id);
    if (!s.copie) throw new Error('pas_de_copie');
    return s;
  };
  const etat = async (s) => envoyer({ t: 'copie_etat', session: s.id, branche: s.copie.branche, principale: s.copie.principale, ...(await etatCopie(s.copie)) });

  const ordres = {
      methode_lire: (m) => vue(m.projet),

      methode_enregistrer(m) {
        if (m.portee === 'projet') enregistrerProjet(String(m.projet || ''), { reglages: m.reglages, commandes: m.commandes });
        else enregistrerServeur(m.reglages || {});
        envoyer({ t: 'methode_enregistree', portee: m.portee === 'projet' ? 'projet' : 'serveur' });
        vue(m.portee === 'projet' ? m.projet : null);
      },

      copie_etat: async (m) => etat(copieDe(m.session)),

      // Environnement d'essai : la commande proposée (retenue pour le projet, sinon devinée d'après package.json).
      env_proposer(m) {
        const s = session(m.session);
        const retenue = commandesDuDossier(s.dossier).dev || null;
        envoyer({ t: 'env_proposition', session: s.id, commande: retenue || detecterCommande(s.dossier), retenue: Boolean(retenue), actif: methodeDuDossier(s.dossier).environnement !== 'non', ...(environnementDe(s.id) ? { environnement: environnementDe(s.id) } : {}) });
      },

      // La personne a vu la commande et clique « Lancer » : elle est retenue pour le projet, puis lancée.
      async env_demarrer(m) {
        const s = session(m.session);
        const commande = String(m.commande || '').trim();
        if (!commande || commande.length > 300 || /[\n\r\0]/.test(commande)) throw new Error('commande_invalide');
        if (methodeDuDossier(s.dossier).environnement === 'non') throw new Error('environnement_desactive');
        retenirCommande(s.dossier, commande);
        envoyer({ t: 'environnement', session: s.id, ...(await lancerEnvironnement(s, commande)) });
      },

      env_arreter(m) {
        const s = session(m.session);
        arreterEnvironnement(s.id);
      },

      env_etat(m) {
        const s = session(m.session);
        envoyer({ t: 'environnement', session: s.id, ...(environnementDe(s.id) || { statut: 'aucun' }) });
      },

      // Ramener le travail de la copie dans la branche de départ du projet (voir ramenerCopie pour les refus).
      async copie_ramener(m) {
        const s = copieDe(m.session);
        if (s.etat.occupe) throw new Error('discussion_occupee');
        const r = await ramenerCopie(s.copie);
        s.emettre({ t: 'info', code: 'copie_ramenee', branche: s.copie.branche, principale: s.copie.principale, n: r.avance });
        await etat(s);
      },

      // Supprimer la copie d'une discussion : la discussion se ferme d'abord (son IA travaille dans ce dossier).
      async copie_supprimer(m) {
        const s = copieDe(m.session);
        if (s.etat.occupe) throw new Error('discussion_occupee');
        const copie = s.copie;
        const e = await etatCopie(copie);
        if (e.existe && e.modifies && m.forcer !== true) throw new Error('copie_non_enregistree');
        fermerSession(s.id);
        const r = await supprimerCopie(copie, { forcer: m.forcer === true });
        envoyer({ t: 'copie_supprimee', session: s.id, branche: copie.branche, brancheGardee: r.brancheGardee });
      },

      // Copies présentes dans un projet (réglages du projet) : de quoi faire le ménage.
      async copies_lister(m) {
        const dossier = resoudreProjet(String(m.projet || ''));
        const liste = [];
        for (const chemin of copiesDuProjet(dossier)) {
          const c = await decrireCopie(chemin);
          if (c) liste.push({ nom: path.basename(chemin), branche: c.branche, principale: c.principale, ...(await etatCopie(c)) });
        }
        envoyer({ t: 'copies', projet: m.projet, liste });
      },

      // Supprimer une copie qui ne sert plus à aucune discussion ouverte (réglages du projet).
      async copie_effacer(m) {
        const dossier = resoudreProjet(String(m.projet || ''));
        const chemin = path.join(dossier, DOSSIER_COPIES, String(m.nom || ''));
        const c = copieDuChemin(chemin) && existsSync(chemin) ? await decrireCopie(chemin) : null;
        if (!c) throw new Error('copie_absente');
        if (occupantsDu(chemin)) throw new Error('copie_utilisee');
        const r = await supprimerCopie(c, { forcer: m.forcer === true });
        envoyer({ t: 'copie_supprimee', projet: m.projet, branche: c.branche, brancheGardee: r.brancheGardee });
        await ordres.copies_lister({ projet: m.projet });
      },
  };
  return { ordres, fermer() {} };
}
