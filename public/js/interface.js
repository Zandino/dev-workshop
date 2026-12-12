// Habillage de l'atelier : icônes des pages statiques, recherche de la barre latérale (⌘K ou Ctrl+K), textes de la
// marque et des réglages repliés. Branché par ajouts.js, après la traduction de la page.
import { ajouterTextes } from './i18n.js';
import { poserIcones } from './icones.js';

ajouterTextes({
  fr: { marque_sous: 'L’atelier des développeurs', rechercher: 'Rechercher', reglages_barre: 'Réglages · langue, dictée, voix', barre_tiroir: 'Projets et discussions' },
  en: { marque_sous: 'The developers’ workshop', rechercher: 'Search', reglages_barre: 'Settings · language, dictation, voice', barre_tiroir: 'Projects and conversations' },
});

const apple = () => /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || '');

/** `ouvrirRecherche()` : ouvre « Toutes les discussions », le curseur dans son champ de recherche. */
export function initInterface({ ouvrirRecherche }) {
  poserIcones();
  const touche = document.getElementById('touche-recherche');
  if (touche && apple()) touche.textContent = '⌘K';
  const bouton = document.getElementById('ouvrir-recherche');
  bouton?.setAttribute('aria-keyshortcuts', apple() ? 'Meta+K' : 'Control+K');
  bouton?.addEventListener('click', ouvrirRecherche);
  document.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() !== 'k' || e.altKey || e.shiftKey || !(apple() ? e.metaKey : e.ctrlKey)) return;
    if (e.target.closest?.('.panneau-terminal')) return; // Ctrl+K appartient au shell dans un terminal
    e.preventDefault();
    ouvrirRecherche();
  });
  brancherTiroir();
}

/** Petit écran : la barre latérale en tiroir. Échap, un clic à côté ou le choix d'une discussion la referme. */
function brancherTiroir() {
  const bouton = document.getElementById('ouvrir-tiroir');
  const barre = document.getElementById('barre-laterale');
  if (!bouton || !barre) return;
  const regler = (ouvert) => {
    document.body.classList.toggle('tiroir-ouvert', ouvert);
    bouton.setAttribute('aria-expanded', String(ouvert));
    if (ouvert) barre.querySelector('button')?.focus();
  };
  bouton.addEventListener('click', () => regler(!document.body.classList.contains('tiroir-ouvert')));
  document.body.addEventListener('click', (e) => e.target === document.body && regler(false));
  barre.addEventListener('click', (e) => e.target.closest('.sous-liste .ligne, #liste-vivantes .ligne') && regler(false));
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !document.body.classList.contains('tiroir-ouvert')) return;
    regler(false);
    bouton.focus();
  });
}
