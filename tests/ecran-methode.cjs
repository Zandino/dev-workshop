// Essai de l'écran de la méthode de travail dans un vrai navigateur, sur le serveur entier aux fausses IA (instance
// jetable) : panneau, copie à la 2e discussion, environnement d'essai dans son cadre, vérification en fin de tour,
// réglages du projet, tickets (faux gh). Facultatif : il demande Playwright et son Chromium (pas une dépendance).
//   NODE_PATH=<dossier node_modules contenant playwright> node tests/ecran-methode.cjs <dossier du code> <dossier jetable>
const { chromium } = require('playwright');
const { spawn, execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const [code, B] = process.argv.slice(2);
const PORT = 5370;
const sortie = path.join(B, 'captures');
fs.rmSync(B, { recursive: true, force: true });
for (const d of ['config', 'projets/boutique', 'home', 'captures']) fs.mkdirSync(path.join(B, d), { recursive: true });
const projet = path.join(B, 'projets/boutique');
const git = (...a) => execFileSync('git', ['-C', projet, ...a], { encoding: 'utf8' });
fs.writeFileSync(path.join(projet, 'package.json'), JSON.stringify({ scripts: { dev: 'node dev.cjs' } }));
fs.writeFileSync(path.join(projet, 'dev.cjs'), "require('http').createServer((q,r)=>{r.setHeader('content-type','text/html; charset=utf-8');r.end('<h1>Boutique en essai</h1><script>console.error(\"oups\")</script>')}).listen(process.env.PORT,'127.0.0.1');\n");
git('init', '-q', '-b', 'main'); git('config', 'user.email', 'e@example.invalid'); git('config', 'user.name', 'E'); git('add', '.'); git('commit', '-q', '-m', 'départ');
const env = { ...process.env, DEVWORKSHOP_CONFIG: path.join(B, 'config'), DEVWORKSHOP_ROOT: path.join(B, 'projets'), DEVWORKSHOP_PORT: String(PORT), HOME: path.join(B, 'home'), DEVWORKSHOP_FAUX_MEMOIRE_LIBRE: '1' };
// HOME jetable : Chromium de Playwright retrouvé par son chemin habituel
env.PLAYWRIGHT_BROWSERS_PATH = path.join(process.env.HOME, '.cache', 'ms-playwright');
env.DEVWORKSHOP_FAUX_ECRIRE = '1';
env.DEVWORKSHOP_GH = path.join(code, 'tests/faux/gh.mjs');
env.DEVWORKSHOP_FAUX_GH_ETAT = path.join(B, 'gh.json');
fs.writeFileSync(env.DEVWORKSHOP_FAUX_GH_ETAT, JSON.stringify({
  issues: [1, 2, 3].map((n) => ({ number: n, title: `Bug numéro ${n}`, url: `https://github.example/i/${n}`, labels: n === 2 ? [{ name: 'urgent' }] : [] })),
  tickets: Object.fromEntries([1, 2, 3].map((n) => [n, { number: n, title: `Bug numéro ${n}`, url: `https://github.example/i/${n}`, body: `Le panier ${n} plante.`, comments: [] }])),
}));
const cache = env.PLAYWRIGHT_BROWSERS_PATH;
const coquille = fs.readdirSync(cache).find((d) => d.startsWith('chromium_headless_shell-'));
env.DEVWORKSHOP_CHROMIUM = path.join(cache, coquille, 'chrome-headless-shell-linux64', 'chrome-headless-shell');
const serveur = spawn(process.execPath, [path.join(code, 'tests/faux/serveur.mjs')], { env, stdio: ['ignore', 'pipe', 'pipe'] });
let journal = '';
serveur.stdout.on('data', (d) => { journal += d; });
serveur.stderr.on('data', (d) => { journal += d; });
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const bilan = [];
const noter = (nom, ok, detail = '') => { bilan.push(Boolean(ok)); console.log(`${ok ? 'OK  ' : 'ÉCHEC'} ${nom}${detail ? ' — ' + detail : ''}`); };
(async () => {
  await pause(2500);
  const jeton = fs.readFileSync(path.join(B, 'config', 'jeton'), 'utf8').trim();
  const nav = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
  const page = await nav.newPage({ viewport: { width: 1400, height: 900 } });
  const erreurs = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  page.on('console', (m) => m.type() === 'error' && erreurs.push(m.text()));
  await page.goto(`http://localhost:${PORT}/#jeton=${jeton}`);
  await page.waitForSelector('#liste-projets button', { timeout: 15000 });
  await page.evaluate(() => localStorage.setItem('devworkshop.langue', 'fr'));
  // Panneau « Méthode de travail »
  await page.click('#ouvrir-methode');
  await page.waitForSelector('#panneau-methode .champs-methode', { timeout: 10000 });
  await page.screenshot({ path: path.join(sortie, '1-methode.png') });
  const nb = await page.$$eval('#panneau-methode [data-cle]', (x) => x.length);
  noter('panneau méthode : 12 réglages', nb === 12, String(nb));
  await page.selectOption('#panneau-methode select[data-cle="verification"]', 'complet');
  await page.click('#panneau-methode button.principal');
  await page.waitForTimeout(500);
  const fichier = path.join(B, 'config', 'methode.json');
  noter('enregistrer : seul l’écart aux défauts est gardé', fs.existsSync(fichier) && JSON.stringify(JSON.parse(fs.readFileSync(fichier, 'utf8'))) === '{"verification":"complet"}', fs.existsSync(fichier) ? fs.readFileSync(fichier, 'utf8') : 'absent');
  await page.click('#panneau-methode button.discret');
  await page.waitForTimeout(400);
  noter('revenir aux défauts', fs.readFileSync(fichier, 'utf8').trim() === '{}');
  await page.click('#panneau-methode header button');
  // Projet, puis deux discussions : la seconde part dans une copie
  await page.click('#liste-projets button:has-text("boutique")');
  await page.waitForTimeout(500);
  await page.fill('#champ', 'Première discussion');
  await page.click('#envoyer');
  await page.waitForSelector('#fil .message:has-text("Bien reçu")', { timeout: 15000 });
  noter('1re discussion : pas de copie (personne d’autre dans le projet)', await page.isHidden('#bandeau-methode .etiquette-copie').catch(() => true));
  await page.click('#nouvelle');
  await page.waitForTimeout(400);
  await page.fill('#champ', 'Deuxième discussion');
  await page.click('#envoyer');
  await page.waitForSelector('#bandeau-methode .etiquette-copie', { timeout: 15000 });
  const etiquette = await page.textContent('#bandeau-methode .etiquette-copie');
  noter('2e discussion : copie de travail affichée (branche dw/…)', /branche dw\//.test(etiquette), etiquette);
  noter('fil : info de la copie', await page.isVisible('#fil .fin-tour:has-text("sa propre copie")'));
  const copiesDisque = fs.readdirSync(path.join(B, 'projets', '.dw-copies', 'boutique')).filter((n) => n.startsWith('dw-'));
  noter('copie créée sur le disque', copiesDisque.length === 1, copiesDisque.join(','));
  await page.screenshot({ path: path.join(sortie, '2-copie.png') });
  // Environnement d'essai
  await page.click('#bandeau-methode button:has-text("Environnement")');
  await page.waitForSelector('#bandeau-methode .proposition-env input', { timeout: 10000 });
  const cmd = await page.inputValue('#bandeau-methode .proposition-env input');
  noter('commande proposée d’après package.json', cmd === 'npm run dev', cmd);
  await page.screenshot({ path: path.join(sortie, '3-proposition.png') });
  await page.click('#bandeau-methode .proposition-env button.principal');
  await page.waitForSelector('#bandeau-methode .etat-env.pret', { timeout: 60000 });
  noter('commande retenue pour le projet', JSON.parse(fs.readFileSync(path.join(B, 'config', 'projets', 'boutique', 'methode.json'), 'utf8')).commandes.dev === 'npm run dev');
  await page.click('#bandeau-methode button:has-text("Afficher")');
  const cadre = await page.waitForSelector('iframe.cadre-env', { timeout: 10000 });
  const f = await cadre.contentFrame();
  await f.waitForSelector('h1', { timeout: 15000 });
  noter('environnement affiché dans Dev Workshop (e-<ticket>.localhost)', (await f.textContent('h1')) === 'Boutique en essai' && /^http:\/\/e-[0-9a-f]{24}\.localhost:5370\/$/.test(f.url()), f.url().replace(/e-[0-9a-f]+/, 'e-<ticket>'));
  await page.screenshot({ path: path.join(sortie, '4-environnement.png') });
  await page.click('.voile-env header button:has-text("Fermer")');
  // Vérification en fin de tour : la fausse IA modifie un fichier, la page d'essai écrit une erreur dans la console.
  await page.fill('#champ', 'Modifie la page');
  await page.click('#envoyer');
  const carte = await page.waitForSelector('#fil .verification', { timeout: 90000 });
  const texteCarte = await carte.textContent();
  noter('carte de vérification : problème trouvé, erreur de console citée', /problème trouvé/.test(texteCarte) && /oups/.test(texteCarte), texteCarte.slice(0, 160));
  noter('capture affichée dans la carte', Boolean(await carte.$('img')));
  await page.waitForSelector('#fil .verification-auto', { timeout: 20000 });
  const auto = await page.textContent('#fil .verification-auto');
  noter('rapport envoyé à l’IA, signé « Vérification automatique »', /Vérification automatique de Dev Workshop/.test(auto));
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(sortie, '6-verification.png'), fullPage: false });
  // Réglages du projet : bloc méthode
  await page.click('button.reglages-projet');
  await page.waitForSelector('#panneau-projet .bloc-methode .champs-methode', { timeout: 10000 });
  const devVu = await page.inputValue('#panneau-projet .bloc-methode input[placeholder^="npm run dev"]');
  noter('réglages du projet : bloc méthode, commande retenue visible', devVu === 'npm run dev', devVu);
  await page.click('#panneau-projet .bloc-methode button:has-text("Voir les copies")');
  await page.waitForSelector('#panneau-projet .ligne-copie', { timeout: 10000 });
  noter('copies du projet listées', (await page.$$('#panneau-projet .ligne-copie')).length === 1);
  await page.$eval('#panneau-projet .bloc-methode', (el) => el.scrollIntoView());
  await page.screenshot({ path: path.join(sortie, '5-projet.png') });
  noter('pas de « null » écrit dans le bloc', !/\bnull\b/.test(await page.textContent('#panneau-projet .bloc-methode')));
  // Tickets : deux choisis, deux discussions, chacune dans sa copie
  await page.click('#panneau-projet button:has-text("Traiter des tickets")');
  await page.waitForSelector('#panneau-projet .liste-tickets input[type=checkbox]', { timeout: 10000 });
  noter('tickets listés (3)', (await page.$$('#panneau-projet .liste-tickets input[type=checkbox]')).length === 3);
  await page.check('#panneau-projet .liste-tickets input[value="1"]');
  await page.check('#panneau-projet .liste-tickets input[value="2"]');
  await page.click('#panneau-projet .liste-tickets button.principal');
  await page.waitForSelector('.notification:has-text("discussion(s) ouverte(s)"), [class*=notif]:has-text("discussion(s) ouverte(s)")', { timeout: 30000 }).catch(() => null);
  await page.waitForTimeout(1500);
  const copiesApres = fs.readdirSync(path.join(B, 'projets', '.dw-copies', 'boutique')).filter((n) => n.startsWith('dw-ticket-'));
  noter('deux copies « ticket » créées', copiesApres.length === 2, copiesApres.join(','));
  const titres = await page.$$eval('#liste-projets *', (els) => els.map((e) => e.textContent).join(' | '));
  noter('deux discussions « #1 » et « #2 » dans la barre', /#1 Bug/.test(titres) && /#2 Bug/.test(titres), titres.slice(0, 200));
  noter('aucune erreur dans la page', !erreurs.filter((x) => !/oups/.test(x)).length, erreurs.join(' | ').slice(0, 300));
  await nav.close();
  serveur.kill('SIGTERM');
  await pause(1500);
  const ok = bilan.filter(Boolean).length;
  console.log(`${ok}/${bilan.length} vérifications passées`);
  if (/error|erreur/i.test(journal)) console.log('journal serveur :', journal.split('\n').filter((l) => /error|erreur/i.test(l)).slice(0, 5).join('\n'));
  process.exit(ok === bilan.length ? 0 : 1);
})().catch(async (e) => { console.log('ARRÊT', e.message.split('\n')[0]); serveur.kill('SIGTERM'); console.log(journal.slice(-1500)); process.exit(1); });
