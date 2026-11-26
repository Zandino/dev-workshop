// « Méthode de travail » : comment les discussions travaillent dans un projet (copie Git par discussion,
// environnement d'essai, vérification en fin de tour, compétences, suivi des propositions de modification…).
// Trois niveaux, du plus général au plus précis :
//   1. les défauts livrés (DEFAUT), pensés pour marcher sans rien régler ;
//   2. les réglages du serveur (écran « Méthode de travail »), dans <réglages>/methode.json ;
//   3. pour un projet : le fichier partagé du dépôt (.devworkshop/methode.json, pour toute l'équipe), puis les
//      réglages de la personne pour ce projet (<réglages>/projets/<nom>/methode.json), qui ont le dernier mot.
// Le fichier du dépôt est du contenu du projet : un dépôt cloné, ou une IA qui l'écrit, ne doit pas pouvoir faire
// lancer des commandes au serveur, ni lâcher la bride (corrections automatiques, compétences écrites seules…). Il
// ne peut donc que rendre plus prudent, et les commandes (serveur de dev, tests) ne viennent jamais de lui.
import { mkdirSync, readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { DOSSIER_CONFIG, RACINE_PROJETS } from './securite.mjs';
import { NOM_PROJET } from './projets.mjs';

/**
 * Choix possibles, du plus prudent au plus libre (l'ordre sert à « ne peut que rendre plus prudent »), et défaut.
 * Les nombres : [min, max, défaut], plus petit = plus prudent.
 */
const CHOIX = {
  copies: [['jamais', 'plusieurs', 'toujours'], 'plusieurs'],
  environnement: [['non', 'demande', 'auto'], 'demande'],
  verification: [['aucun', 'leger', 'complet'], 'leger'],
  competences: [['jamais', 'proposer', 'auto'], 'proposer'],
  preuves: [['rien', 'captures', 'video'], 'captures'],
  suiviPr: [['non', 'prevenir', 'corriger'], 'prevenir'],
  modeles: [['econome', 'equilibre', 'meilleur'], 'econome'],
};
const NOMBRES = {
  corrections: [0, 5, 2],
  maxEnvironnements: [1, 6, 2],
  arretMinutes: [5, 240, 30],
  tickets: [1, 10, 3],
};
// Ce que le dépôt peut régler librement (sans risque) ; le reste, seulement dans le sens prudent.
const LIBRES_DEPOT = new Set(['copies', 'preuves', 'modeles', 'pages']);
const MAX_PAGES = 10;
const MAX_COMMANDE = 300;

export const DEFAUT = Object.freeze({
  ...Object.fromEntries(Object.entries(CHOIX).map(([k, [, d]]) => [k, d])),
  ...Object.fromEntries(Object.entries(NOMBRES).map(([k, [, , d]]) => [k, d])),
  pages: ['/'],
});

const FICHIER_SERVEUR = path.join(DOSSIER_CONFIG, 'methode.json');
const fichierProjet = (nom) => path.join(DOSSIER_CONFIG, 'projets', nom, 'methode.json');
const fichierDepot = (nom) => path.join(RACINE_PROJETS, nom, '.devworkshop', 'methode.json');

const lireJson = (f) => {
  try {
    const d = JSON.parse(readFileSync(f, 'utf8'));
    return d && typeof d === 'object' && !Array.isArray(d) ? d : {};
  } catch {
    return {};
  }
};

/** Chemins de pages à charger : « /», « /admin »… Rien d'autre qu'un chemin (ni hôte ni protocole). */
function pagesValides(v) {
  const liste = (Array.isArray(v) ? v : String(v || '').split(/[,\n]/)).map((p) => String(p).trim()).filter(Boolean);
  const bonnes = liste.filter((p) => /^\/[\w\-./?=&%#~]*$/.test(p) && !p.startsWith('//')).slice(0, MAX_PAGES);
  return bonnes.length ? bonnes : null;
}

/** Ne garde que les réglages connus et valides (les autres sont ignorés, jamais une erreur). */
export function nettoyer(saisie) {
  const r = {};
  if (!saisie || typeof saisie !== 'object') return r;
  for (const [k, [valeurs]] of Object.entries(CHOIX)) if (valeurs.includes(saisie[k])) r[k] = saisie[k];
  for (const [k, [min, max]] of Object.entries(NOMBRES)) {
    const n = Number(saisie[k]);
    if (saisie[k] !== '' && saisie[k] != null && Number.isInteger(n) && n >= min && n <= max) r[k] = n;
  }
  const pages = saisie.pages === undefined ? null : pagesValides(saisie.pages);
  if (pages) r.pages = pages;
  return r;
}

/** Commandes d'un projet (serveur de dev, essais) : réglées par la personne, jamais lues dans le dépôt. */
function commandesValides(c) {
  const r = {};
  for (const k of ['dev', 'tests']) {
    const v = String(c?.[k] ?? '').trim();
    if (v && v.length <= MAX_COMMANDE && !/[\n\r\0]/.test(v)) r[k] = v;
  }
  return r;
}

/** Le dépôt ne peut que rendre plus prudent : une valeur plus libre que celle déjà en place est ignorée. */
function plusPrudent(base, depot) {
  const r = { ...base };
  for (const [k, v] of Object.entries(depot)) {
    if (LIBRES_DEPOT.has(k)) r[k] = v;
    else if (CHOIX[k]) {
      const ordre = CHOIX[k][0];
      if (ordre.indexOf(v) <= ordre.indexOf(base[k])) r[k] = v;
    } else if (NOMBRES[k] && v <= base[k]) r[k] = v;
  }
  return r;
}

export const lireServeur = () => nettoyer(lireJson(FICHIER_SERVEUR));

const projetValide = (nom) => {
  const n = String(nom || '');
  if (!NOM_PROJET.test(n) || statSync(path.join(RACINE_PROJETS, n), { throwIfNoEntry: false })?.isDirectory() !== true) throw new Error('projet_inconnu');
  return n;
};

/** Réglages de la personne pour ce projet : { reglages, commandes }. */
export function lireProjet(nom) {
  const d = lireJson(fichierProjet(projetValide(nom)));
  return { reglages: nettoyer(d.reglages), commandes: commandesValides(d.commandes) };
}

export const lireDepot = (nom) => nettoyer(lireJson(fichierDepot(projetValide(nom))));

/** Réglages en vigueur : pour le serveur seul (projet absent), ou pour un projet. */
export function methodeDe(nom = null) {
  const serveur = { ...DEFAUT, ...lireServeur() };
  if (!nom) return serveur;
  const p = lireProjet(nom);
  return { ...plusPrudent(serveur, lireDepot(nom)), ...p.reglages };
}

/** Réglages en vigueur pour le projet qui contient `dossier` (une copie de travail comprise). */
export function methodeDuDossier(dossier) {
  const nom = path.relative(RACINE_PROJETS, dossier).split(path.sep)[0];
  try {
    return NOM_PROJET.test(nom) ? methodeDe(nom) : methodeDe();
  } catch {
    return methodeDe();
  }
}

export function commandesDuDossier(dossier) {
  const nom = path.relative(RACINE_PROJETS, dossier).split(path.sep)[0];
  try {
    return NOM_PROJET.test(nom) ? lireProjet(nom).commandes : {};
  } catch {
    return {};
  }
}

function ecrire(f, d) {
  mkdirSync(path.dirname(f), { recursive: true, mode: 0o700 });
  writeFileSync(f, JSON.stringify(d, null, 2) + '\n', { mode: 0o600 });
}

/** Enregistre les réglages du serveur ; `{}` revient aux défauts. Rend ce qui a été retenu. */
export function enregistrerServeur(saisie) {
  const r = nettoyer(saisie);
  ecrire(FICHIER_SERVEUR, r);
  return r;
}

/** Enregistre les réglages et les commandes de la personne pour un projet. */
export function enregistrerProjet(nom, { reglages, commandes } = {}) {
  const n = projetValide(nom);
  const d = { reglages: nettoyer(reglages), commandes: commandesValides(commandes) };
  ecrire(fichierProjet(n), d);
  return d;
}

/** Tout ce que l'écran affiche : les défauts, chaque niveau, et le résultat. */
export function vueMethode(nom = null) {
  const vue = { defaut: DEFAUT, serveur: lireServeur(), choix: Object.fromEntries(Object.entries(CHOIX).map(([k, [v]]) => [k, v])), nombres: NOMBRES };
  if (!nom) return { ...vue, effectif: methodeDe() };
  const p = lireProjet(nom);
  return { ...vue, projet: nom, depot: lireDepot(nom), depotPresent: existsSync(fichierDepot(nom)), personne: p.reglages, commandes: p.commandes, effectif: methodeDe(nom) };
}
