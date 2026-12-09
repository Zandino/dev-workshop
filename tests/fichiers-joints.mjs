// Fichiers joints (serveur/fichiers.mjs) : reçus par morceaux et rangés dans le projet, puis cités dans le message.
// Une discussion qui travaille dans sa copie (copies.mjs) les retrouve : ils y sont recopiés (relevé le 09/12/2026).
//   node tests/fichiers-joints.mjs   (DEVWORKSHOP_ROOT : dossier jetable ; projet « essai »)
import { mkdirSync, mkdtempSync, readFileSync, existsSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const B = mkdtempSync(path.join(tmpdir(), 'dw-joints-'));
process.env.DEVWORKSHOP_ROOT ||= path.join(B, 'projets');
process.env.DEVWORKSHOP_CONFIG ||= path.join(B, 'config');
const P = path.join(process.env.DEVWORKSHOP_ROOT, 'essai');
const COPIE = path.join(process.env.DEVWORKSHOP_ROOT, '.dw-copies', 'essai', 'dw-discussion-a1b2c3');
for (const d of [P, COPIE, path.join(P, 'src')]) mkdirSync(d, { recursive: true });
writeFileSync(path.join(P, 'src', 'app.js'), 'code du projet');

const { receptions, messageAvecFichiers } = await import('../serveur/fichiers.mjs');
const { copieDuChemin } = await import('../serveur/copies.mjs');
const { RACINE_PROJETS } = await import('../serveur/securite.mjs');

const bilan = [];
const noter = (nom, ok, detail = '') => {
  bilan.push(Boolean(ok));
  console.log(`${ok ? 'OK  ' : 'ÉCHEC'} ${nom}${detail ? ' — ' + detail : ''}`);
};
const refus = (f) => {
  try { f(); return null; } catch (e) { return e.message; }
};

// Import depuis l'écran : rangé dans le projet affiché.
const r = receptions();
const recu = r.morceau(P, { id: 'abcdef12', index: 0, total: 1, nom: 'export equipe.zip', donnees: Buffer.from('ZIP!').toString('base64') });
noter('reçu : rangé dans .devworkshop/fichiers du projet', /^\.devworkshop\/fichiers\/\d{8}-\d{6}-export_equipe\.zip$/.test(recu.chemin) && readFileSync(path.join(P, recu.chemin), 'utf8') === 'ZIP!', recu.chemin);

// Discussion dans le projet même : comme avant.
const ici = messageAvecFichiers('Regarde.', P, [recu.chemin], true);
noter('discussion dans le projet : le fichier est cité', ici.includes(`- ${recu.chemin}`));

// Discussion dans sa copie : sans le projet d'origine, introuvable (l'ancien comportement) ; avec, recopié dans la copie.
noter('copie sans projet d’origine : introuvable', refus(() => messageAvecFichiers('Regarde.', COPIE, [recu.chemin], true)) === 'fichier_introuvable');
const c = copieDuChemin(COPIE);
const depuis = c && path.join(RACINE_PROJETS, c.projet);
noter('le projet d’origine se déduit du dossier de la copie', depuis === path.join(RACINE_PROJETS, 'essai'), depuis);
const msg = messageAvecFichiers('Regarde.', COPIE, [recu.chemin], true, depuis);
noter('copie : le fichier est cité, même chemin relatif', msg.includes(`- ${recu.chemin}`));
noter('… et recopié dans la copie, où l’IA le lit', readFileSync(path.join(COPIE, recu.chemin), 'utf8') === 'ZIP!');
noter('… sans partir dans la branche de la copie (.gitignore)', readFileSync(path.join(COPIE, '.devworkshop', '.gitignore'), 'utf8') === '*\n');
noter('renvoyé une seconde fois : toujours bon', messageAvecFichiers('Encore.', COPIE, [recu.chemin], true, depuis).includes(recu.chemin));
const sansOutils = messageAvecFichiers('Lis.', COPIE, [recu.chemin], false, depuis);
noter('IA sans outils : le contenu est inclus depuis la copie', sansOutils.includes('ZIP!'));

// Ce qui reste refusé, même avec le projet d'origine.
noter('un fichier du projet hors des fichiers joints : refusé', refus(() => messageAvecFichiers('x', COPIE, ['src/app.js'], true, depuis)) === 'fichier_introuvable' && !existsSync(path.join(COPIE, 'src', 'app.js')));
noter('une remontée « .. » : refusée', refus(() => messageAvecFichiers('x', COPIE, ['.devworkshop/fichiers/../../src/app.js'], true, depuis)) === 'fichier_introuvable');
noter('un fichier joint absent partout : introuvable', refus(() => messageAvecFichiers('x', COPIE, ['.devworkshop/fichiers/absent.png'], true, depuis)) === 'fichier_introuvable');
noter('un dossier ordinaire n’est pas une copie', copieDuChemin(P) === null);

const echecs = bilan.filter((x) => !x).length;
console.log(`${bilan.length - echecs}/${bilan.length} vérifications réussies.`);
process.exit(echecs);
