// Aucun style ni script en ligne : les pages HTML n'en portent aucun, et le code ne pose pas de nouveau style
// sur les éléments. La politique de sécurité (style-src 'self') bloque déjà les attributs style= ; ce garde
// empêche d'en écrire. Les usages existants (taille de champ, largeur réglée à la main, couleur d'un membre)
// passent par le CSSOM ou des variables CSS : ils sont figés ici, un fichier n'a le droit que d'en perdre.
// Usage : node tests/sans-style.mjs (sans serveur) ; tests/ecran.mjs l'appelle aussi.
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ici = fileURLToPath(import.meta.url);
const racineDepot = path.dirname(path.dirname(ici));

/** Relevé du 12/12/2026 sur la branche de refonte : nombre d'usages par fichier, à ne pas dépasser.
 *  dom.js : faux positif assumé, le style: 'currency' d'Intl.NumberFormat. */
export const STYLES_FIGES = { 'public/js/equipe.js': 7, 'public/js/jauge.js': 1, 'public/js/saisie.js': 2, 'public/js/terminal.js': 1, 'public/js/dom.js': 1 };

const PAGES = ['public/index.html', 'public/equipe.html', 'bureau/accueil/index.html', 'bureau/accueil/port.html'];
const DOSSIERS_JS = ['public/js', 'bureau/accueil'];
/** el.style.x, el.style[…], el.style = …, Object.assign(el.style, …), { style: … } passé à h(), setAttribute('style'), cssText. */
const STYLE_JS = /\.style\s*(?:\.|\[|=(?!=))|\bstyle:\s*[`'"]|setAttribute\(\s*['"]style['"]|\bcssText\b|assign\(\s*[\w.]+\.style\b/g;

/** Défauts d'une page HTML : attribut style, balise <style>, script sans src, gestionnaire on…= en ligne. */
export function defautsPage(html) {
  const defauts = [];
  if (/<[^>]+\sstyle\s*=/i.test(html)) defauts.push('attribut style=');
  if (/<style[\s>]/i.test(html)) defauts.push('balise <style>');
  if (/<script(?![^>]*\ssrc\s*=)[^>]*>/i.test(html)) defauts.push('script en ligne');
  if (/<[^>]+\son[a-z]+\s*=/i.test(html)) defauts.push('gestionnaire on…= en ligne');
  return defauts;
}

/** Nombre d'usages de style dans un source JS (commentaires de ligne exclus). */
export function usagesStyle(source) {
  return source.split('\n').filter((l) => !/^\s*(\/\/|\*)/.test(l)).join('\n').match(STYLE_JS)?.length ?? 0;
}

/** Les vérifications, sous la forme [nom, ok, détail]. */
export function verifierSansStyle(racine = racineDepot) {
  const resultats = [];
  for (const page of PAGES) {
    const defauts = defautsPage(readFileSync(path.join(racine, page), 'utf8'));
    resultats.push([`${page} : ni style ni script en ligne`, defauts.length === 0, defauts.join(', ')]);
  }
  const depassements = [];
  for (const dossier of DOSSIERS_JS) {
    for (const f of readdirSync(path.join(racine, dossier)).filter((n) => n.endsWith('.js'))) {
      const rel = `${dossier}/${f}`;
      const n = usagesStyle(readFileSync(path.join(racine, rel), 'utf8'));
      if (n > (STYLES_FIGES[rel] ?? 0)) depassements.push(`${rel} : ${n} (au plus ${STYLES_FIGES[rel] ?? 0})`);
    }
  }
  resultats.push(['aucun nouveau style posé depuis le code', depassements.length === 0, depassements.join(' ; ')]);
  return resultats;
}

if (process.argv[1] && path.resolve(process.argv[1]) === ici) {
  const resultats = verifierSansStyle();
  // Le garde doit mordre : une page et un fichier fautifs inventés doivent être refusés.
  resultats.push(['le garde voit un style en ligne', defautsPage('<p style="color:red">x</p><script>alert(1)</script><a onclick="x()">').length === 3]);
  resultats.push(['le garde compte un style posé', usagesStyle("el.style.color = 'red';\nh('p', { style: `x` });\nh('p', { style: 'color:red' });\nel.style = 'x';\nel.style['color'] = 'red';\nObject.assign(el.style, { color: 'red' });\nel.setAttribute('style', 'x');") === 7]);
  for (const [nom, ok, detail] of resultats) console.log(`${ok ? 'OK  ' : 'ÉCHEC'} ${nom}${detail ? ' — ' + detail : ''}`);
  const echecs = resultats.filter(([, ok]) => !ok).length;
  console.log(`\n${resultats.length - echecs}/${resultats.length} vérifications réussies.`);
  process.exit(echecs ? 1 : 0);
}
