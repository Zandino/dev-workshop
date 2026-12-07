// Essai du bouton « Redémarrer la discussion » dans un vrai navigateur, sur le serveur entier aux fausses IA (instance
// jetable) : caché sans discussion, visible dans une discussion ; un clic la redémarre (même discussion, ligne dans
// le fil) ; quand elle travaille, on te demande d'abord (« Annuler » ne fait rien). Facultatif : il demande
// Playwright et son Chromium (pas une dépendance).
//   NODE_PATH=<dossier node_modules contenant playwright> node tests/ecran-redemarrer.cjs <dossier du code> <dossier jetable>
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const [code, B] = process.argv.slice(2);
const PORT = 5372;
fs.rmSync(B, { recursive: true, force: true });
for (const d of ['config', 'projets/boutique', 'home']) fs.mkdirSync(path.join(B, d), { recursive: true });
const env = { ...process.env, DEVWORKSHOP_CONFIG: path.join(B, 'config'), DEVWORKSHOP_ROOT: path.join(B, 'projets'), DEVWORKSHOP_PORT: String(PORT), HOME: path.join(B, 'home'), DEVWORKSHOP_FAUX_MEMOIRE_LIBRE: '1', DEVWORKSHOP_FAUX_BLOQUER: '1' };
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
  await page.addInitScript(() => localStorage.setItem('devworkshop.langue', 'fr'));
  await page.goto(`http://localhost:${PORT}/#jeton=${jeton}`);
  await page.waitForSelector('#liste-projets button', { timeout: 15000 });
  await page.click('#liste-projets button:has-text("boutique")');
  await page.waitForTimeout(500);
  noter('sans discussion : pas de bouton', await page.isHidden('#redemarrer-session'));
  await page.fill('#champ', 'Bonjour');
  await page.click('#envoyer');
  await page.waitForSelector('#fil .message:has-text("Bien reçu")', { timeout: 15000 });
  noter('dans une discussion : bouton visible', await page.isVisible('#redemarrer-session'));
  const avant = await page.$$eval('#fil .message', (x) => x.length);
  await page.click('#redemarrer-session');
  await page.waitForSelector('#fil .fin-tour:has-text("Discussion redémarrée")', { timeout: 15000 });
  noter('un clic : « Discussion redémarrée » dans le fil, messages gardés', (await page.$$eval('#fil .message', (x) => x.length)) >= avant);
  await page.fill('#champ', 'Encore là ?');
  await page.click('#envoyer');
  await page.waitForFunction(() => document.querySelectorAll('#fil .message').length && [...document.querySelectorAll('#fil .message')].filter((m) => /Bien reçu/.test(m.textContent)).length >= 2, null, { timeout: 15000 });
  noter('elle répond de nouveau après le redémarrage', true);
  // Elle se bloque (« bloque-toi » : la fausse IA travaille sans jamais finir).
  await page.fill('#champ', 'bloque-toi');
  await page.click('#envoyer');
  await page.waitForTimeout(800);
  let question = '';
  page.once('dialog', (d) => { question = d.message(); d.dismiss(); });
  await page.click('#redemarrer-session');
  await page.waitForTimeout(600);
  const lignes = () => page.$$eval('#fil .fin-tour', (x) => x.filter((e) => /Discussion redémarrée/.test(e.textContent)).length);
  noter('en plein travail : on te demande d’abord ; « Annuler » ne fait rien', /tour en cours sera coupé/.test(question) && (await lignes()) === 1, question);
  page.once('dialog', (d) => d.accept());
  await page.click('#redemarrer-session');
  await page.waitForSelector('#fil .fin-tour:has-text("le tour en cours a été coupé")', { timeout: 15000 });
  noter('« OK » : redémarrée, la ligne dit que le tour a été coupé', true);
  await page.screenshot({ path: path.join(B, 'redemarrer.png') });
  await page.fill('#champ', 'Et maintenant ?');
  await page.click('#envoyer');
  await page.waitForFunction(() => [...document.querySelectorAll('#fil .message')].filter((m) => /Bien reçu/.test(m.textContent)).length >= 3, null, { timeout: 15000 });
  noter('débloquée : elle répond de nouveau', true);
  noter('aucune erreur dans la page', !erreurs.length, erreurs.join(' | ').slice(0, 300));
  await nav.close();
  serveur.kill('SIGTERM');
  await pause(1500);
  const ok = bilan.filter(Boolean).length;
  console.log(`${ok}/${bilan.length} vérifications passées`);
  process.exit(ok === bilan.length ? 0 : 1);
})().catch(async (e) => { console.log('ARRÊT', e.message.split('\n')[0]); serveur.kill('SIGTERM'); console.log(journal.slice(-1500)); process.exit(1); });
