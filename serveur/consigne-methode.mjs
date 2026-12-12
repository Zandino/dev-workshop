// Consigne « Méthode de travail » donnée aux IA d'une discussion, d'après les réglages du projet (methode.mjs) :
// où elle travaille (copie Git et sa branche), ce qui se passe à la fin de ses tours (vérification), ses
// compétences de projet (et quand en créer), et, pour la cheffe d'orchestre, le choix des modèles.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { methodeDuDossier, commandesDuDossier } from './methode.mjs';
import { copieDuChemin } from './copies.mjs';

const MAX_COMPETENCES = 40;

/** Compétences du projet : .claude/skills/<nom>/SKILL.md (en-tête « name » et « description »). */
export function competencesDu(dossier) {
  const racine = path.join(dossier, '.claude', 'skills');
  const liste = [];
  let noms = [];
  try {
    noms = readdirSync(racine, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();
  } catch {
    return liste;
  }
  for (const nom of noms.slice(0, MAX_COMPETENCES)) {
    try {
      const texte = readFileSync(path.join(racine, nom, 'SKILL.md'), 'utf8');
      const entete = /^---\r?\n([\s\S]*?)\r?\n---/.exec(texte)?.[1] || '';
      const champ = (k) => new RegExp(`^${k}:\\s*(.+)$`, 'm').exec(entete)?.[1]?.trim().replace(/^["']|["']$/g, '') || '';
      liste.push({ nom: champ('name') || nom, description: champ('description').slice(0, 300), fichier: path.posix.join('.claude/skills', nom, 'SKILL.md') });
    } catch { /* dossier sans SKILL.md : ignoré */ }
  }
  return liste;
}

const MODELES = {
  econome: 'Choix des modèles : économe. Donne aux tâches simples (recherche, petite modification, fusion sans conflit, rédaction courte) le modèle le moins cher qui suffit ; garde les modèles forts pour ce qui le demande vraiment.',
  equilibre: 'Choix des modèles : équilibré. Modèle moyen par défaut ; le plus fort pour l’architecture et les bugs difficiles, le plus léger pour les tâches mécaniques.',
  meilleur: 'Choix des modèles : la qualité d’abord. Prends le modèle le plus fort dès que la tâche n’est pas triviale.',
};

/**
 * Texte de consigne pour une discussion qui travaille dans `dossier`. `cheffe` : chef d'orchestre (choix des
 * modèles) ; `verifiee` : la vérification en fin de tour s'applique (une seule IA, pas le salon ni l'orchestre).
 */
export function consigneMethode(dossier, { cheffe = false, verifiee = true } = {}) {
  const m = methodeDuDossier(dossier);
  const lignes = [];
  const copie = copieDuChemin(dossier);
  if (copie) {
    const branche = `dw/${copie.nom.slice(3)}`;
    lignes.push(`- Tu travailles dans une copie de travail Git du projet (dossier « ${path.basename(dossier)} », branche « ${branche} »), partie du dernier commit du projet : d'autres discussions peuvent travailler en même temps dans le projet ou dans leur propre copie. Enregistre ton travail par des commits sur cette branche ; ne change pas de branche, ne touche pas au dossier principal du projet ni aux autres copies, et ne pousse rien sans l'accord de la personne. Le dossier node_modules de ta copie est celui du projet (un lien, partagé avec les autres discussions) : n'installe, ne mets à jour ni ne supprime aucune dépendance (npm install, npm ci…) sans l'accord de la personne. Quand le travail est prêt, dis-le : elle le ramènera dans le projet, ou te demandera une proposition de modification (PR).`);
  }
  if (verifiee && m.verification !== 'aucun') {
    const essais = m.verification === 'complet' && commandesDuDossier(dossier).tests;
    // La page ne se vérifie que si un environnement d'essai tourne (ou peut partir seul) : ne rien promettre de plus.
    const pages = m.environnement === 'auto' && commandesDuDossier(dossier).dev ? 'charge la page d\'essai dans un navigateur (erreurs JavaScript, requêtes en échec)' : 'charge la page d\'essai dans un navigateur quand un environnement d\'essai tourne pour ta discussion';
    const quoi = essais ? `lance les essais du projet et ${pages}` : pages;
    lignes.push(`- À la fin de chacun de tes tours qui modifie des fichiers, Dev Workshop ${quoi}. S'il trouve un problème, il te l'écrit (message « Vérification automatique ») : corrige-le, ou dis s'il n'a rien à voir avec ton travail.`);
  }
  if (m.environnement !== 'non') {
    lignes.push('- Le serveur de développement du projet peut tourner pour cette discussion (« environnement d’essai », lancé depuis l’écran) : n’en lance pas un autre toi-même sur le même projet ; si tu en as besoin et qu’il ne tourne pas, demande à la personne de le lancer.');
  }
  const competences = competencesDu(dossier);
  if (competences.length) {
    lignes.push(`- Compétences du projet (fichiers d'instructions écrits pour les problèmes qui reviennent) : lis le fichier de celle qui correspond à ta tâche avant de commencer.\n${competences.map((c) => `  - ${c.nom}${c.description ? ` : ${c.description}` : ''} (${c.fichier})`).join('\n')}`);
  }
  if (m.competences === 'proposer') {
    lignes.push('- Quand tu viens de corriger un problème qui risque de revenir (une erreur d’environnement, une manipulation récurrente, un piège du projet), propose à la personne d’en faire une compétence : un fichier .claude/skills/<nom>/SKILL.md (en-tête « name » et « description », puis la marche à suivre) dans le dépôt, partagé avec l’équipe. Ne l’écris qu’après son accord ; si elle existe déjà, propose de la mettre à jour.');
  } else if (m.competences === 'auto') {
    lignes.push('- Quand tu viens de corriger un problème qui risque de revenir, crée ou mets à jour la compétence correspondante (.claude/skills/<nom>/SKILL.md, en-tête « name » et « description ») dans le dépôt, et dis-le dans ta réponse.');
  }
  if (cheffe && MODELES[m.modeles]) lignes.push(`- ${MODELES[m.modeles]}`);
  return lignes.length ? `Méthode de travail de ce projet (réglée dans Dev Workshop) :\n${lignes.join('\n')}` : '';
}
