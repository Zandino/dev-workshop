// Faux `gh` (GitHub CLI) pour les essais de la méthode de travail : il répond d'après le fichier JSON
// DEVWORKSHOP_FAUX_GH_ETAT ({ pr, lignes, issues, tickets: { <n>: ticket } }) et note chaque appel dans
// DEVWORKSHOP_FAUX_GH_JOURNAL. Formes reconnues : pr view <branche> --json …, api repos/{owner}/{repo}/pulls/<n>/comments,
// issue list …, issue view <n> --json ….
import { appendFileSync, readFileSync } from 'node:fs';

const args = process.argv.slice(2);
if (process.env.DEVWORKSHOP_FAUX_GH_JOURNAL) appendFileSync(process.env.DEVWORKSHOP_FAUX_GH_JOURNAL, JSON.stringify({ args, cwd: process.cwd() }) + '\n');
let etat = {};
try { etat = JSON.parse(readFileSync(process.env.DEVWORKSHOP_FAUX_GH_ETAT, 'utf8')); } catch { /* vide */ }
const sortir = (o) => { process.stdout.write(JSON.stringify(o)); process.exit(0); };
const echouer = (m) => { process.stderr.write(m + '\n'); process.exit(1); };

if (args[0] === 'pr' && args[1] === 'view') {
  if (!etat.pr || etat.pr.branche !== args[2]) echouer('no pull requests found for branch');
  sortir(etat.pr);
}
if (args[0] === 'api' && /pulls\/\d+\/comments$/.test(args[1] || '')) sortir(etat.lignes || []);
if (args[0] === 'issue' && args[1] === 'list') sortir(etat.issues || []);
if (args[0] === 'issue' && args[1] === 'view') {
  const t = etat.tickets?.[args[2]];
  if (!t) echouer('issue not found');
  sortir(t);
}
echouer('commande inconnue du faux gh : ' + args.join(' '));
