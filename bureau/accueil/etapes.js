// Étapes d'une connexion, tirées des phases que le logiciel annonce vraiment (« avancement ») : rien n'est simulé.
// Chargé avant accueil.js, dont il utilise h et t (appelés seulement plus tard).
'use strict';

/** Les trois étapes visibles, et les phases annoncées qui appartiennent à chacune. */
const ETAPES_CONNEXION = [
  { cle: 'etapes_ssh', phases: ['ssh'] },
  { cle: 'etapes_serveur', phases: ['demarrage', 'deja_lance', 'demarre'] },
  { cle: 'etapes_tunnel', phases: ['tunnel'] },
];

/** Rang de la phase dans la liste (3 = atelier ouvert), ou -1 si ce n'est pas une phase de connexion. */
function rangConnexion(phase) {
  if (phase === 'ouvert') return ETAPES_CONNEXION.length;
  return ETAPES_CONNEXION.findIndex((e) => e.phases.includes(phase));
}

/** Liste ordonnée : coche verte pour ce qui est fait, numéro bleu pour l'étape en cours, gris pour la suite. */
function listeEtapes(phase) {
  const rang = rangConnexion(phase);
  if (rang < 0) return null;
  return h('div.etat.connexion', { role: 'status' },
    h('h3', {}, t('etapes_titre')),
    h('ol.etapes', {}, ETAPES_CONNEXION.map((e, i) => {
      const etat = i < rang ? 'fait' : i === rang ? 'encours' : 'attente';
      return h(`li.${etat}`, { 'aria-current': etat === 'encours' ? 'step' : null },
        h('span.marque-etape', { 'aria-hidden': 'true' }, etat === 'fait' ? '' : String(i + 1)),
        h('span', {}, t(e.cle)),
        etat === 'fait' ? h('span.lu', {}, t('etapes_fait')) : null);
    })),
    h('p.detail-etape', {}, t('etape_' + phase)));
}
