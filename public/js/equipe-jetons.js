// Équipe en direct : la répartition des jetons de la discussion entre ses membres. Une barre en SVG (largeurs et
// couleurs en attributs : aucun style en ligne) et sa légende, en pourcentage.
import { h } from './dom.js';
import { t, ajouterTextes } from './i18n.js';

ajouterTextes({
  fr: { jetons_discussion: 'Jetons de la discussion' },
  en: { jetons_discussion: 'Conversation tokens' },
});

const NS = 'http://www.w3.org/2000/svg';

/** `membres` : ceux de l'équipe ; `couleurDe(style)` : la teinte d'un membre ; `court(n)` : « 12k ». Rien sans jetons. */
export function repartitionJetons(membres, couleurDe, court) {
  const avec = membres.filter((m) => m.jetons > 0);
  const total = avec.reduce((n, m) => n + m.jetons, 0);
  if (!total) return null;
  const barre = document.createElementNS(NS, 'svg');
  barre.setAttribute('viewBox', '0 0 100 6');
  barre.setAttribute('preserveAspectRatio', 'none');
  barre.setAttribute('aria-hidden', 'true');
  let x = 0;
  for (const m of avec) {
    const part = (m.jetons / total) * 100;
    const rect = document.createElementNS(NS, 'rect');
    for (const [cle, valeur] of Object.entries({ x, y: 0, width: part, height: 6, fill: couleurDe(m.style) })) rect.setAttribute(cle, valeur);
    barre.append(rect);
    x += part;
  }
  return h('section.jetons-equipe', {},
    h('header', {}, t('jetons_discussion'), h('span', {}, court(total))),
    barre,
    h('ul', {}, avec.map((m) => h('li', {}, `${m.prenom} ${Math.round((m.jetons / total) * 100)} %`))));
}
