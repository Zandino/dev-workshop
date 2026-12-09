// Fichiers joints de bout en bout par le canal (serveur/canal.mjs) : l'écran envoie le fichier par morceaux pour le
// projet affiché, puis le message ; la discussion travaille dans sa copie (copies.mjs) et l'IA reçoit le fichier.
// Vécu le 09/12/2026 : le message était refusé (« fichier introuvable »). Sans aucune vraie IA (tests/faux/ia.mjs).
//   node tests/fichiers-joints-canal.mjs   (réglages et projets dans des dossiers temporaires)
import { register } from 'node:module';
import { EventEmitter } from 'node:events';
import { mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

process.env.DEVWORKSHOP_CONFIG = mkdtempSync(path.join(tmpdir(), 'dw-joints-canal-'));
process.env.DEVWORKSHOP_ROOT ||= mkdtempSync(path.join(tmpdir(), 'dw-projets-'));
register('./faux/crochet.mjs', import.meta.url);
const faux = await import('./faux/ia.mjs');
const { ouvrirSession, fermerSession } = await import('../serveur/sessions.mjs');
const { brancher } = await import('../serveur/canal.mjs');

const bilan = [];
const noter = (nom, ok, detail = '') => {
  bilan.push(Boolean(ok));
  console.log(`${ok ? 'OK  ' : 'ÉCHEC'} ${nom}${detail ? ' — ' + detail : ''}`);
};
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

const PROJET = path.join(process.env.DEVWORKSHOP_ROOT, 'essai');
const COPIE = path.join(process.env.DEVWORKSHOP_ROOT, '.dw-copies', 'essai', 'dw-discussion-a1b2c3');
for (const d of [PROJET, COPIE]) mkdirSync(d, { recursive: true });

// Un écran branché sur le canal.
const JETON = 'jeton-essai-0123456789abcdef';
const ws = Object.assign(new EventEmitter(), { readyState: 1, recus: [], send(d) { this.recus.push(JSON.parse(d)); }, close() {} });
brancher(ws, JETON);
const dire = async (m) => {
  ws.emit('message', Buffer.from(JSON.stringify(m)));
  await pause(60);
};
await dire({ t: 'bonjour', jeton: JETON });

faux.comportements.defaut = faux.repondre('Bien reçu.');
for (const [nom, dossier] of [['dans sa copie', COPIE], ['dans le projet même', PROJET]]) {
  const s = await ouvrirSession({ compte: faux.compte('defaut'), dossier, mode: 'default' });
  ws.recus.length = 0;
  await dire({ t: 'fichier', projet: 'essai', id: `abcdef${nom.length}0`, index: 0, total: 1, nom: 'export.zip', donnees: Buffer.from('ZIP!').toString('base64') });
  const recu = ws.recus.find((e) => e.t === 'fichier_recu');
  const avant = faux.envois.length;
  await dire({ t: 'envoyer', session: s.id, texte: 'Regarde ce fichier.', fichiers: [recu?.chemin] });
  const refus = ws.recus.find((e) => e.t === 'refus');
  const envoye = faux.envois.slice(avant).map((e) => e.texte).join('\n');
  noter(`discussion ${nom} : message accepté`, recu && !refus, JSON.stringify(refus || null));
  noter(`discussion ${nom} : l’IA reçoit le chemin du fichier`, recu && envoye.includes(`- ${recu.chemin}`));
  let lu = null;
  try { lu = readFileSync(path.join(dossier, recu.chemin), 'utf8'); } catch { /* absent */ }
  noter(`discussion ${nom} : le fichier est là où l’IA travaille`, lu === 'ZIP!');
  fermerSession(s.id);
}

const echecs = bilan.filter((x) => !x).length;
console.log(`${bilan.length - echecs}/${bilan.length} vérifications réussies.`);
process.exit(echecs);
