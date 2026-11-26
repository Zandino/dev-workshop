// Essai du fournisseur Junie (serveur/fournisseurs/junie.mjs) et du moteur ACP dans sa forme « configOptions »,
// contre un faux Junie (tests/faux/junie-acp.mjs) qui reprend les réponses du vrai (relevé du 27/11/2026).
// Sans IA ni compte : dossiers jetables.   node tests/junie.mjs
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const B = mkdtempSync(path.join(tmpdir(), 'dw-junie-'));
const JOURNAL = path.join(B, 'faux.jsonl');
process.env.DEVWORKSHOP_CONFIG = path.join(B, 'config');
process.env.DEVWORKSHOP_JUNIE = path.join(ICI, 'faux', 'junie-acp.mjs');
process.env.DEVWORKSHOP_FAUX_JOURNAL = JOURNAL;
process.env.DEVWORKSHOP_ROOT = path.join(B, 'projets');
mkdirSync(process.env.DEVWORKSHOP_CONFIG, { recursive: true });
mkdirSync(process.env.DEVWORKSHOP_ROOT, { recursive: true });
// Règles communes (~/.claude/CLAUDE.md du serveur) : un HOME jetable qui en a.
process.env.HOME = path.join(B, 'home');
process.env.USERPROFILE = process.env.HOME;
mkdirSync(path.join(process.env.HOME, '.claude'), { recursive: true });
writeFileSync(path.join(process.env.HOME, '.claude', 'CLAUDE.md'), 'Règle commune d’essai.\n');

const { creerCompte, compte, definirCle, listerComptes } = await import('../serveur/comptes.mjs');
const junie = await import('../serveur/fournisseurs/junie.mjs');
const { fournisseurDe } = await import('../serveur/fournisseurs/index.mjs');

const bilan = [];
const noter = (nom, ok, detail = '') => {
  bilan.push(Boolean(ok));
  console.log(`${ok ? 'OK  ' : 'ÉCHEC'} ${nom}${detail ? ' — ' + detail : ''}`);
};
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const journal = () => (existsSync(JOURNAL) ? readFileSync(JOURNAL, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
async function attendre(liste, test, ms = 10000) {
  const fin = Date.now() + ms;
  while (Date.now() < fin) {
    const e = liste.find(test);
    if (e) return e;
    await pause(50);
  }
  return null;
}

// --- Compte
const id = creerCompte({ type: 'junie', nom: 'Junie essai' });
const c = compte(id);
const vue = listerComptes().find((x) => x.id === id);
noter('compte Junie : dossier propre', c.dossier && existsSync(c.dossier));
noter('compte Junie : pas de « Se connecter » (jeton seul)', !vue.connectable);
noter('compte Junie : marqué externe, jeton absent', vue.externe === true && vue.cle === 0);
noter('fournisseur déclaré', fournisseurDe(c) === junie || typeof fournisseurDe(c).ouvrir === 'function');

// --- État du compte
let e = await junie.etatCompte(c);
noter('sans jeton : non connecté, motif clair', !e.connecte && /aucun jeton Junie/.test(e.motif || ''), e.motif);

definirCle(id, 'refuse');
e = await junie.etatCompte(c);
noter('jeton refusé au premier message (« cancelled » après le signal) : non connecté', !e.connecte && /refuse ce jeton/.test(e.motif || ''), e.motif);

definirCle(id, 'erreur');
e = await junie.etatCompte(c);
noter('jeton refusé par une erreur d’authentification : non connecté', !e.connecte && /refuse ce jeton/.test(e.motif || ''), e.motif);

definirCle(id, 'bon-jeton-essai');
e = await junie.etatCompte(c);
noter('bon jeton : connecté', e.connecte === true, JSON.stringify(e));
// L'annulation qui suit n'a pas toujours le temps d'arriver : l'outil est arrêté juste après, ce qui coupe aussi le message.
noter('vérification : un message d’essai court a été envoyé', journal().some((x) => x.recu === 'session/prompt' && x.params.texte === 'Réponds seulement : ok'));
const envoisAvant = journal().filter((x) => x.recu === 'session/prompt').length;
e = await junie.etatCompte(c);
noter('jeton déjà jugé : pas de nouveau message d’essai (panneau rouvert)', e.connecte && journal().filter((x) => x.recu === 'session/prompt').length === envoisAvant);
noter('listerComptes : longueur du jeton seulement', listerComptes().find((x) => x.id === id).cle === 'bon-jeton-essai'.length);

const lance = journal().filter((x) => x.lancement).at(-1)?.lancement;
noter('lancé en ACP (--acp=true)', lance?.argv.includes('--acp=true'), JSON.stringify(lance?.argv));
noter('JUNIE_HOME = dossier du compte', lance?.junieHome === path.join(c.dossier, '.junie'), lance?.junieHome);
noter('règles communes posées dans AGENTS.md du compte', /Règle commune d’essai/.test(lance?.agents || ''));

// --- Installation absente
const avant = process.env.DEVWORKSHOP_JUNIE;
const cheminAvant = process.env.PATH;
delete process.env.DEVWORKSHOP_JUNIE;
process.env.PATH = path.join(B, 'vide');
e = await junie.etatCompte(c);
noter('Junie non installé : motif avec la commande d’installation', !e.connecte && /install\.sh/.test(e.motif || ''), e.motif);
process.env.DEVWORKSHOP_JUNIE = avant;
process.env.PATH = cheminAvant;

// --- Session : modèle et mode par configOptions
rmSync(JOURNAL, { force: true });
const projet = path.join(B, 'projet');
mkdirSync(projet);
const evts = [];
let p = junie.ouvrir({ compte: c, dossier: projet, modele: 'mix.hard', mode: 'plan', consigne: 'Consigne d’essai.', connecteurs: [], outilsDw: null }, (x) => evts.push(x));
const pret = await attendre(evts, (x) => x.t === 'pret');
const capa = evts.find((x) => x.t === 'capacites');
noter('modèles listés depuis configOptions (groupes aplatis)', capa?.modeles?.length === 3, JSON.stringify(capa?.modeles));
noter('nom affiché avec le vrai modèle', capa?.modeles?.find((m) => m.id === 'mix.hard')?.nom === 'Hard (Claude Opus 5.5)');
noter('modèle demandé appliqué par set_config_option', pret?.modele === 'mix.hard' && journal().some((x) => x.recu === 'session/set_config_option' && x.params.configId === 'model' && x.params.value === 'mix.hard'));
noter('mode plan appliqué par set_config_option', pret?.mode === 'plan' && journal().some((x) => x.recu === 'session/set_config_option' && x.params.configId === 'mode' && x.params.value === 'plan'));

p.envoyer('Bonjour');
const tour = await attendre(evts, (x) => x.t === 'tour');
const texte = evts.filter((x) => x.t === 'assistant').flatMap((x) => x.blocs).find((b) => b.type === 'texte')?.texte;
noter('tour fini, réponse reçue', tour?.ok && texte === 'Réponse de mix.hard en mode plan', texte);
noter('consigne en tête du premier message', /^Consigne d’essai\.\n\nBonjour$/.test(journal().find((x) => x.recu === 'session/prompt')?.params.texte || ''));

await p.reglerModele('v1:12:jetbrains-ai:claude-sonnet-5-5');
noter('changer de modèle : set_config_option (set_model est refusé par Junie)', journal().some((x) => x.recu === 'session/set_config_option' && x.params.value === 'v1:12:jetbrains-ai:claude-sonnet-5-5') && !journal().some((x) => x.recu === 'session/set_model'));
await p.reglerMode('default');
let refus = null;
await p.reglerMode('bypassPermissions').catch((err) => { refus = err.message; });
noter('« tout autoriser » refusé : Junie n’a que normal et plan', refus === 'mode_refuse');

// --- Accord avant une commande
evts.length = 0;
p.envoyer('lance une commande');
const demande = await attendre(evts, (x) => x.t === 'permission');
noter('commande : demande d’accord à l’écran', demande?.outil === 'ls -la', JSON.stringify(demande));
p.repondrePermission(demande?.id, { decision: 'autoriser' });
await attendre(evts, (x) => x.t === 'tour');
noter('accord transmis à Junie', journal().some((x) => x.permission?.outcome?.optionId === 'oui'));
p.fermer();

// --- Modèle inconnu : la session s'ouvre avec celui du compte
evts.length = 0;
p = junie.ouvrir({ compte: c, dossier: projet, modele: 'modele-disparu', mode: 'default', consigne: '', connecteurs: [], outilsDw: null }, (x) => evts.push(x));
const pret2 = await attendre(evts, (x) => x.t === 'pret');
noter('modèle inconnu : session ouverte avec le modèle du compte', pret2?.modele === 'mix.normal', JSON.stringify(pret2));
p.fermer();

// --- Jeton refusé au premier message : message clair, pour les deux formes du refus
for (const forme of ['erreur', 'refuse']) {
definirCle(id, forme);
evts.length = 0;
p = junie.ouvrir({ compte: c, dossier: projet, modele: null, mode: 'default', consigne: '', connecteurs: [], outilsDw: null }, (x) => evts.push(x));
await attendre(evts, (x) => x.t === 'pret');
p.envoyer('Bonjour');
const echec = await attendre(evts, (x) => x.t === 'tour');
noter(`jeton refusé (${forme}) : tour en échec avec un message clair`, echec && !echec.ok && /refuse ce jeton Junie/.test(echec.message || ''), echec?.message);
p.fermer();
}

await pause(300);
rmSync(B, { recursive: true, force: true });
const ok = bilan.filter(Boolean).length;
console.log(`${ok}/${bilan.length} vérifications passées`);
process.exit(ok === bilan.length ? 0 : 1);
