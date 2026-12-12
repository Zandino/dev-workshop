// En-tête commun des panneaux (feuilles en verre) : une pastille d'icône en dégradé, le titre et son sous-titre, des
// actions éventuelles, puis le bouton rond de fermeture (son nom reste lu : « Fermer »). Ré-exporté par dom.js ; ce
// module n'importe pas dom.js (pas d'import circulaire), d'où les createElement.
import { icone } from './icones.js';
import { t, ajouterTextes } from './i18n.js';

ajouterTextes({
  fr: {
    sous_comptes: 'Les IA que l’atelier peut faire travailler', sous_salon: 'Plusieurs IA se répondent sur ta demande, puis s’arrêtent',
    sous_discussions: 'Tous projets confondus', sous_connecteurs: 'Donnés à toutes les IA qui y ont droit',
    sous_methode: 'Comment les IA travaillent dans tes projets', sous_memoire: 'Ce que l’IA garde de cette discussion',
  },
  en: {
    sous_comptes: 'The AIs the workshop can put to work', sous_salon: 'Several AIs answer each other on your request, then stop',
    sous_discussions: 'Across all projects', sous_connecteurs: 'Given to every AI allowed to use them',
    sous_methode: 'How the AIs work in your projects', sous_memoire: 'What the AI keeps from this conversation',
  },
});

const el = (balise, classe, ...enfants) => {
  const e = document.createElement(balise);
  if (classe) e.className = classe;
  e.append(...enfants.filter((x) => x != null && x !== false));
  return e;
};

/**
 * `titre`, `sous` (facultatif) ; `icone` et `teinte` (bleu, rose, vert, orange, violet, gris) pour la pastille ;
 * `fermer()` ; `actions` : des boutons placés avant celui de fermeture.
 */
export function entetePanneau({ titre, sous = '', icone: nom = '', teinte = 'bleu', fermer, actions = [] }) {
  const bouton = el('button', 'fermer-rond', icone('fermer'), el('span', 'lu', t('fermer')));
  bouton.type = 'button';
  bouton.title = t('fermer');
  bouton.addEventListener('click', fermer);
  return el('header', 'entete-panneau',
    nom ? el('span', `pastille-panneau teinte-${teinte}`, icone(nom)) : null,
    el('div', 'titres-panneau', el('h2', '', titre), sous ? el('p', 'sous-titre', sous) : null),
    ...actions,
    bouton);
}
