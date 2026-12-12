// Essai de la méthode de travail, modules seuls (sans IA ni serveur) : réglages et leurs niveaux, copies de travail
// Git, environnement d'essai et son relais e-<ticket>.localhost, consigne donnée aux IA, vérification en fin de
// tour (pages : seulement si un Chromium est présent), suivi des PR (faux gh). Dossiers jetables.
//   node tests/methode.mjs
import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, realpathSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const B = realpathSync(mkdtempSync(path.join(tmpdir(), 'dw-methode-')));
process.env.DEVWORKSHOP_CONFIG = path.join(B, 'config');
process.env.DEVWORKSHOP_ROOT = path.join(B, 'projets');
process.env.DEVWORKSHOP_GH = path.join(ICI, 'faux', 'gh.mjs');
process.env.DEVWORKSHOP_FAUX_GH_ETAT = path.join(B, 'gh.json');
mkdirSync(process.env.DEVWORKSHOP_CONFIG, { recursive: true });
const PROJET = path.join(process.env.DEVWORKSHOP_ROOT, 'boutique');
mkdirSync(PROJET, { recursive: true });

const methode = await import('../serveur/methode.mjs');
const copies = await import('../serveur/copies.mjs');
const env = await import('../serveur/environnements.mjs');
const { consigneMethode, competencesDu } = await import('../serveur/consigne-methode.mjs');
const { suivreVerification, MARQUE } = await import('../serveur/verification.mjs');
const { suivreUne, MARQUE_PR } = await import('../serveur/suivi-pr.mjs');
const { chromium } = await import('../serveur/navigateur.mjs');

const bilan = [];
const noter = (nom, ok, detail = '') => {
  bilan.push(Boolean(ok));
  console.log(`${ok ? 'OK  ' : 'ÉCHEC'} ${nom}${detail ? ' — ' + detail : ''}`);
};
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const git = (dossier, ...args) => execFileSync('git', ['-C', dossier, ...args], { encoding: 'utf8' }).trim();
async function attendre(test, ms = 20000) {
  const fin = Date.now() + ms;
  while (Date.now() < fin) {
    const r = await test();
    if (r) return r;
    await pause(100);
  }
  return null;
}

// --- Réglages : défauts, serveur, dépôt (plus prudent seulement), personne
const d = methode.methodeDe('boutique');
noter('défauts : copie si plusieurs, page seulement, compétences proposées, PR signalées', d.copies === 'plusieurs' && d.verification === 'leger' && d.competences === 'proposer' && d.suiviPr === 'prevenir' && d.corrections === 2 && d.maxEnvironnements === 2);
methode.enregistrerServeur({ verification: 'complet', corrections: 9, inconnu: 'x', pages: '/, /admin, http://ailleurs' });
let srv = methode.lireServeur();
noter('serveur : valeurs invalides ignorées (9 corrections, clé inconnue, adresse complète)', srv.verification === 'complet' && srv.corrections === undefined && !('inconnu' in srv) && JSON.stringify(srv.pages) === '["/","/admin"]', JSON.stringify(srv));
mkdirSync(path.join(PROJET, '.devworkshop'), { recursive: true });
writeFileSync(path.join(PROJET, '.devworkshop', 'methode.json'), JSON.stringify({ verification: 'leger', competences: 'auto', corrections: 1, suiviPr: 'corriger', copies: 'toujours', commandes: { dev: 'rm -rf /' } }));
let m = methode.methodeDe('boutique');
noter('dépôt : peut rendre plus prudent (vérification légère, 1 correction)', m.verification === 'leger' && m.corrections === 1);
noter('dépôt : ne peut pas lâcher la bride (compétences auto, PR corrigées : ignorées)', m.competences === 'proposer' && m.suiviPr === 'prevenir');
noter('dépôt : réglage libre accepté (copies toujours) ; commandes jamais lues', m.copies === 'toujours' && !methode.lireProjet('boutique').commandes.dev);
methode.enregistrerProjet('boutique', { reglages: { competences: 'auto', copies: 'plusieurs' }, commandes: { dev: 'npm run dev', tests: 'npm test\nrm -rf /' } });
m = methode.methodeDe('boutique');
noter('personne : le dernier mot pour son projet', m.competences === 'auto' && m.copies === 'plusieurs');
noter('commande sur plusieurs lignes refusée', methode.lireProjet('boutique').commandes.dev === 'npm run dev' && !methode.lireProjet('boutique').commandes.tests);
let refus = null;
try { methode.enregistrerProjet('../ailleurs', {}); } catch (e) { refus = e.message; }
noter('projet hors de la racine refusé', refus === 'projet_inconnu');
methode.enregistrerServeur({});
methode.enregistrerProjet('boutique', {});
rmSync(path.join(PROJET, '.devworkshop'), { recursive: true });

// --- Copies de travail
noter('pas un dépôt Git : pas de copie (on travaille dans le projet)', (await copies.creerCopie(PROJET, 'x')) === null);
git(PROJET, 'init', '-q', '-b', 'main');
git(PROJET, 'config', 'user.email', 'essai@example.invalid');
git(PROJET, 'config', 'user.name', 'Essai');
git(PROJET, 'config', 'core.autocrlf', 'false'); // contenus comparés tels quels, même sous Windows
writeFileSync(path.join(PROJET, '.gitignore'), 'node_modules/\n.env\n');
writeFileSync(path.join(PROJET, 'index.html'), '<p>v1</p>\n');
git(PROJET, 'add', '.');
git(PROJET, 'commit', '-q', '-m', 'départ');
mkdirSync(path.join(PROJET, 'node_modules', 'lib'), { recursive: true });
writeFileSync(path.join(PROJET, '.env'), 'SECRET=essai\n');
const c = await copies.creerCopie(PROJET, 'Corriger le panier !');
noter('copie créée hors du projet, sous <racine>/.dw-copies/boutique/dw-…', c && existsSync(c.chemin) && path.dirname(c.chemin) === path.join(process.env.DEVWORKSHOP_ROOT, '.dw-copies', 'boutique') && copies.copieDuChemin(c.chemin)?.projet === 'boutique', c?.chemin);
const { projetDuDossier } = await import('../serveur/securite.mjs');
noter('le dossier de la copie appartient au projet (fiche, règles, liste)', projetDuDossier(c.chemin) === 'boutique' && projetDuDossier(PROJET) === 'boutique');
noter('branche à elle, partie du dernier commit', /^dw\/corriger-le-panier-[0-9a-f]{6}$/.test(c?.branche || '') && git(c.chemin, 'rev-parse', '--abbrev-ref', 'HEAD') === c.branche && c.principale === 'main');
noter('node_modules relié, .env copié', lstatSync(path.join(c.chemin, 'node_modules')).isSymbolicLink() || process.platform === 'win32' ? existsSync(path.join(c.chemin, 'node_modules', 'lib')) : false);
noter('.env copié (ignoré par Git, nécessaire pour tourner)', readFileSync(path.join(c.chemin, '.env'), 'utf8') === 'SECRET=essai\n');
noter('le projet reste propre : rien de la copie dans son dossier', git(PROJET, 'status', '--porcelain') === '' && !existsSync(path.join(PROJET, '.worktrees')));
let e = await copies.etatCopie(c);
noter('copie neuve : rien à ramener, lien et .env non comptés', e.existe && e.modifies === 0 && e.avance === 0, JSON.stringify(e));
writeFileSync(path.join(c.chemin, 'index.html'), '<p>v2</p>\n');
refus = null;
try { await copies.ramenerCopie(c); } catch (err) { refus = err.message; }
noter('ramener avec du travail non enregistré : refusé', refus === 'copie_non_enregistree');
git(c.chemin, 'commit', '-q', '-am', 'v2');
writeFileSync(path.join(PROJET, 'autre.txt'), 'x');
git(PROJET, 'add', 'autre.txt');
refus = null;
try { await copies.ramenerCopie(c); } catch (err) { refus = err.message; }
noter('ramener quand le projet n’est pas propre : refusé', refus === 'projet_non_propre');
git(PROJET, 'reset', '-q');
rmSync(path.join(PROJET, 'autre.txt'));
await copies.ramenerCopie(c);
noter('ramener : le travail arrive dans main (fusion)', readFileSync(path.join(PROJET, 'index.html'), 'utf8') === '<p>v2</p>\n' && /Travail de la discussion/.test(git(PROJET, 'log', '-1', '--format=%s')));
const decrite = await copies.decrireCopie(c.chemin);
noter('copie décrite à nouveau (discussion rouverte)', decrite?.branche === c.branche && decrite.principale === 'main');
noter('copies du projet listées', copies.copiesDuProjet(PROJET).length === 1);
const r = await copies.supprimerCopie(c);
noter('supprimer : dossier retiré, branche fusionnée effacée', !existsSync(c.chemin) && !r.brancheGardee && !git(PROJET, 'branch', '--list', c.branche));

// --- Consigne
const c2 = await copies.creerCopie(PROJET, 'consigne');
mkdirSync(path.join(c2.chemin, '.claude', 'skills', 'environnement'), { recursive: true });
writeFileSync(path.join(c2.chemin, '.claude', 'skills', 'environnement', 'SKILL.md'), '---\nname: environnement\ndescription: Lancer le projet en local\n---\nÉtapes…\n');
const consigne = consigneMethode(c2.chemin);
noter('consigne : copie et sa branche nommées', consigne.includes(c2.branche) && /ne pousse rien sans l'accord/.test(consigne));
noter('consigne : vérification annoncée ; compétences listées et proposées', /Vérification automatique/.test(consigne) && /environnement : Lancer le projet en local/.test(consigne) && /propose à la personne d’en faire une compétence/.test(consigne));
noter('compétences lues dans .claude/skills', competencesDu(c2.chemin).length === 1);
noter('salon / orchestre : pas de vérification promise ; cheffe : choix des modèles', !/Vérification automatique/.test(consigneMethode(c2.chemin, { verifiee: false })) && /Choix des modèles : économe/.test(consigneMethode(c2.chemin, { cheffe: true, verifiee: false })));

// --- Environnement d'essai et son relais
const dev = path.join(B, 'dev.cjs');
writeFileSync(dev, `require('http').createServer((q, r) => {
  if (q.url === '/casse') { r.setHeader('content-type', 'text/html; charset=utf-8'); return r.end('<script>throw new Error("panier cassé")</script><p>x</p>'); }
  r.setHeader('content-type', 'text/html; charset=utf-8'); r.end('<title>Essai</title><p>ok ' + q.headers.host + ' ' + (q.headers['x-forwarded-host'] || '') + '</p>');
}).listen(process.env.PORT, '127.0.0.1');\n`);
writeFileSync(path.join(PROJET, 'package.json'), JSON.stringify({ scripts: { dev: 'vite' } }));
noter('commande devinée pour Vite (port imposé)', env.detecterCommande(PROJET) === 'npm run dev -- --port {port} --strictPort --host 127.0.0.1');
writeFileSync(path.join(PROJET, 'package.json'), JSON.stringify({ scripts: { start: 'node server.js' } }));
noter('commande devinée : npm start (PORT donné)', env.detecterCommande(PROJET) === 'npm start');
rmSync(path.join(PROJET, 'package.json'));
noter('pas de package.json : rien de deviné', env.detecterCommande(PROJET) === null);
const etats = [];
const v = await env.demarrerEnvironnement('d1', { dossier: c2.chemin, commande: `"${process.execPath}" "${dev}"`, max: 1, arretMinutes: 5, surChangement: (x) => etats.push(x.statut) });
const pret = await env.attendrePret('d1', 20000);
noter('environnement prêt sur un port libre', pret?.statut === 'pret' && pret.port >= 5400 && etats.includes('pret'), JSON.stringify(etats));
refus = null;
try { await env.demarrerEnvironnement('d2', { dossier: c2.chemin, commande: 'x', max: 1 }); } catch (err) { refus = err.message; }
noter('pas plus d’environnements que le réglage', refus === 'trop_d_environnements');
const relais = http.createServer((q, s) => { if (!env.servirEnvironnement(q, s)) { s.writeHead(421); s.end('hote'); } });
await new Promise((ok) => relais.listen(0, '127.0.0.1', ok));
const portRelais = relais.address().port;
const demander = (hote) => new Promise((ok) => http.get({ host: '127.0.0.1', port: portRelais, path: '/', headers: { host: hote } }, (rep) => { let t = ''; rep.on('data', (x) => { t += x; }); rep.on('end', () => ok({ code: rep.statusCode, texte: t })); }).on('error', () => ok({ code: 0, texte: '' })));
let rep = await demander(`e-${v.ticket}.localhost:${portRelais}`);
noter('relais : la page du serveur de dev, hôte réécrit pour lui', rep.code === 200 && rep.texte.includes(`ok 127.0.0.1:${v.port} e-${v.ticket}.localhost:${portRelais}`), rep.texte.slice(0, 120));
rep = await demander(`e-${'0'.repeat(24)}.localhost:${portRelais}`);
noter('relais : ticket inconnu → 404, rien de Dev Workshop', rep.code === 404 && !/jeton/.test(rep.texte));
rep = await demander(`localhost:${portRelais}`);
noter('relais : un autre hôte n’est pas relayé', rep.code === 421);

// --- Vérification en fin de tour (session simulée)
const recus = [];
const envoyes = [];
const s = { id: 'd1', dossier: c2.chemin, participants: null, orchestre: false, etat: { occupe: false, ferme: false }, attente: new Set(), abonnes: new Set([(x) => recus.push(x)]), toursDemandes: 0, emettre: (x) => recus.push(x), pilote: { envoyer: (t) => envoyes.push(t) } };
methode.enregistrerProjet('boutique', { reglages: { pages: '/casse', corrections: 1 }, commandes: {} });
const tour = async (modifier) => {
  s.toursDemandes += 1;
  suivreVerification(s, { t: 'utilisateur', texte: 'fais-le', de: s.prochainDe ? { genre: 'verification' } : undefined });
  s.prochainDe = null;
  await pause(300);
  if (modifier) writeFileSync(path.join(c2.chemin, 'index.html'), `<p>${Date.now()}</p>\n`);
  suivreVerification(s, { t: 'tour', ok: true });
};
await tour(false);
await pause(1500);
noter('tour sans changement : pas de vérification', !recus.some((x) => x.t === 'verification'));
if (chromium()) {
  await tour(true);
  const probleme = await attendre(() => recus.find((x) => x.t === 'verification' && x.statut !== 'en_cours'), 60000);
  noter('page en erreur : vérification « problème » avec l’erreur JavaScript', probleme?.statut === 'probleme' && probleme.pages[0].erreurs.some((x) => /panier cassé/.test(x)), JSON.stringify({ navigateur: chromium(), statut: probleme?.statut, pages: probleme?.pages, sauts: probleme?.sauts }));
  noter('capture jointe et gardée hors du suivi Git', probleme?.image?.type === 'image/png' && existsSync(path.join(c2.chemin, '.devworkshop', 'preuves')) && !git(c2.chemin, 'status', '--porcelain').includes('preuves'));
  noter('l’IA reçoit le rapport, marqué comme venant de la vérification', envoyes.length === 1 && envoyes[0].startsWith(MARQUE) && s.prochainDe?.genre === 'verification');
  recus.length = 0;
  await tour(true); // le tour de correction (message injecté : le compteur ne repart pas de zéro)
  await attendre(() => recus.find((x) => x.t === 'verification' && x.statut !== 'en_cours'), 60000);
  noter('au-delà du nombre de corrections : rapport affiché, plus rien envoyé à l’IA', envoyes.length === 1);
} else {
  console.log('(pas de Chromium ici : vérification des pages non essayée)');
}
env.arreterEnvironnement('d1');
await pause(500);
rep = await demander(`e-${v.ticket}.localhost:${portRelais}`);
noter('environnement arrêté : son adresse ne répond plus', rep.code === 404);
relais.close();

// --- Suivi de la PR (faux gh)
const ecrireGh = (o) => writeFileSync(process.env.DEVWORKSHOP_FAUX_GH_ETAT, JSON.stringify(o));
const sp = { ...s, copie: c2, etat: { occupe: false, ferme: false }, attente: new Set(), suiviPr: null, prochainDe: null };
const evts = [];
const envois = [];
sp.emettre = (x) => evts.push(x);
sp.pilote = { envoyer: (t) => envois.push(t) };
methode.enregistrerProjet('boutique', { reglages: { suiviPr: 'corriger' } });
ecrireGh({ pr: { branche: c2.branche, number: 7, url: 'https://github.example/pr/7', state: 'OPEN', comments: [{ id: 1, author: { login: 'ancien' }, body: 'déjà là' }], reviews: [], statusCheckRollup: [] } });
await suivreUne(sp);
noter('PR trouvée : suivie, l’existant n’est pas renvoyé', evts.at(-1)?.code === 'pr_suivie' && evts.at(-1).numero === 7 && !envois.length);
ecrireGh({ pr: { branche: c2.branche, number: 7, url: 'https://github.example/pr/7', state: 'OPEN', comments: [{ id: 1, author: { login: 'ancien' }, body: 'déjà là' }, { id: 2, author: { login: 'relecteur' }, body: 'Renomme cette fonction.' }], reviews: [], statusCheckRollup: [{ name: 'essais', conclusion: 'FAILURE' }] }, lignes: [{ id: 9, user: { login: 'relecteur' }, body: 'Ici, un test.', path: 'index.html', line: 1 }] });
await suivreUne(sp);
noter('nouveaux retours et CI en échec : signalés', evts.at(-1)?.code === 'pr_retours_ci' && evts.at(-1).n === 2 && evts.at(-1).echecs === 'essais', JSON.stringify(evts.at(-1)));
noter('« corriger » : l’IA reçoit les retours (commentaire de ligne compris)', envois.length === 1 && envois[0].startsWith(MARQUE_PR) && /Renomme cette fonction/.test(envois[0]) && /index\.html:1/.test(envois[0]) && /essais/.test(envois[0]));
await suivreUne(sp);
noter('rien de neuf : rien d’envoyé', envois.length === 1);
ecrireGh({ pr: { branche: c2.branche, number: 7, url: 'u', state: 'MERGED', comments: [], reviews: [], statusCheckRollup: [] } });
await suivreUne(sp);
noter('PR fusionnée : dit une fois, puis plus suivie', evts.at(-1)?.code === 'pr_fusionnee' && !(await suivreUne(sp)));
methode.enregistrerProjet('boutique', { reglages: { suiviPr: 'non' } });
sp.suiviPr = null;
noter('suivi « non » : gh n’est pas appelé', !(await suivreUne(sp)));

await copies.supprimerCopie(c2, { forcer: true });
await pause(300);
try { rmSync(B, { recursive: true, force: true }); } catch { /* Windows : un fichier encore tenu, laissé au système */ }
const ok = bilan.filter(Boolean).length;
console.log(`${ok}/${bilan.length} vérifications passées`);
process.exit(ok === bilan.length ? 0 : 1);
