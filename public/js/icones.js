// Icônes au trait, dessinées ici (aucune police d'icônes, aucun emoji) : un <svg class="icone"> qui prend la couleur
// du texte. `icone(nom, libelle)` : avec un libellé, l'icône est lue (role="img") ; sans, elle est décorative.
const NS = 'http://www.w3.org/2000/svg';

// Chaque icône : une liste de formes [balise, attributs], sur une grille de 24.
const FORMES = {
  plus: [['path', { d: 'M12 5v14M5 12h14' }]],
  fermer: [['path', { d: 'M6 6l12 12M18 6L6 18' }]],
  recherche: [['circle', { cx: 11, cy: 11, r: 7 }], ['path', { d: 'm20 20-3.5-3.5' }]],
  envoyer: [['path', { d: 'M12 19V5M6 11l6-6 6 6' }]],
  joindre: [['path', { d: 'M20 11.5 12.2 19.3a5 5 0 0 1-7.1-7.1l7.8-7.8a3.3 3.3 0 0 1 4.7 4.7l-7.8 7.8a1.7 1.7 0 0 1-2.4-2.4l7.1-7.1' }]],
  // Mémoire : deux hémisphères.
  memoire: [['path', { d: 'M12 5.5A3.5 3.5 0 0 0 5.6 7 3.5 3.5 0 0 0 4 13a3.5 3.5 0 0 0 3 5.4A3 3 0 0 0 12 19z' }], ['path', { d: 'M12 5.5A3.5 3.5 0 0 1 18.4 7 3.5 3.5 0 0 1 20 13a3.5 3.5 0 0 1-3 5.4A3 3 0 0 1 12 19z' }], ['path', { d: 'M12 5.5V19' }]],
  // Main levée : la discussion attend ton accord.
  main: [['path', { d: 'M8 13V5.5a1.5 1.5 0 0 1 3 0V11M11 10V4a1.5 1.5 0 0 1 3 0v6M14 10V5.5a1.5 1.5 0 0 1 3 0V13' }], ['path', { d: 'M17 9.5a1.5 1.5 0 0 1 3 0V14a7 7 0 0 1-7 7h-1a6 6 0 0 1-5-2.7L4.3 15a1.6 1.6 0 0 1 2.6-1.8L8 14.5' }]],
  groupe: [['circle', { cx: 9, cy: 8, r: 3 }], ['circle', { cx: 17, cy: 9, r: 2.5 }], ['path', { d: 'M3 19c0-3.3 2.7-5 6-5s6 1.7 6 5M15 14.5c2.8 0 5 1.4 5 4.5' }]],
  agrandir: [['path', { d: 'M15 4h5v5M9 20H4v-5M20 4l-6 6M4 20l6-6' }]],
  reduire: [['path', { d: 'M14 10h5M14 10V5M10 14H5M10 14v5M20 4l-6 6M4 20l6-6' }]],
  detacher: [['rect', { x: 8, y: 8, width: 12, height: 12, rx: 2 }], ['path', { d: 'M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2' }]],
  rattacher: [['rect', { x: 3, y: 4, width: 18, height: 16, rx: 2 }], ['path', { d: 'M15 9l-5 5M10 10v4h4' }]],
  alerte: [['path', { d: 'M12 7v6M12 17h.01' }]],
  fichier: [['path', { d: 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z' }], ['path', { d: 'M14 3v5h5' }]],
  coche: [['path', { d: 'M5 12.5l4.5 4.5L19 7.5' }]],
  bureau: [['rect', { x: 3, y: 4, width: 18, height: 12, rx: 2 }], ['path', { d: 'M8 20h8M12 16v4' }]],
  prise: [['path', { d: 'M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0zM12 17v4' }]],
  bulle: [['path', { d: 'M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7l-5 4v-4H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z' }]],
  personne: [['circle', { cx: 12, cy: 8, r: 4 }], ['path', { d: 'M4 20c0-4 3.6-6 8-6s8 2 8 6' }]],
  code: [['path', { d: 'm8 7-5 5 5 5M16 7l5 5-5 5M13.5 4l-3 16' }]],
  sourire: [['circle', { cx: 12, cy: 12, r: 9 }], ['path', { d: 'M8.5 14.5a4.5 4.5 0 0 0 7 0M9 9.5h.01M15 9.5h.01' }]],
  ondes: [['path', { d: 'M4 14v-4M8 17V7M12 15V9M16 19V5M20 14v-4' }]],
  menu: [['path', { d: 'M4 7h16M4 12h16M4 17h16' }]],
  corbeille: [['path', { d: 'M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3' }]],
  reglages: [['circle', { cx: 12, cy: 12, r: 3 }], ['path', { d: 'M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1' }]],
  dossier: [['path', { d: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z' }]],
};

export function icone(nom, libelle = '') {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', `icone icone-${nom}`);
  if (libelle) {
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', libelle);
  } else svg.setAttribute('aria-hidden', 'true');
  for (const [balise, attributs] of FORMES[nom] || []) {
    const forme = document.createElementNS(NS, balise);
    for (const [cle, valeur] of Object.entries(attributs)) forme.setAttribute(cle, valeur);
    svg.append(forme);
  }
  return svg;
}

/** Remplit les éléments marqués data-icone="nom" (pages statiques : index.html, equipe.html). */
export function poserIcones(racine = document) {
  for (const el of racine.querySelectorAll('[data-icone]')) {
    if (!el.querySelector(':scope > svg.icone')) el.prepend(icone(el.dataset.icone));
  }
}
