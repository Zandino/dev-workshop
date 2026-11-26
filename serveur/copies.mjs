// Copies de travail Git (worktrees) par discussion : deux discussions qui modifient le même projet ne se marchent
// plus dessus. Chaque copie est un dossier <projet>/.worktrees/dw-<nom>-<id> sur sa propre branche dw/<nom>-<id>,
// partie du dernier commit du projet. Rangée DANS le dossier du projet, elle garde la fiche du projet, ses règles
// d'accord et sa liste de discussions (tout ce qui repère le projet au premier dossier sous la racine).
// Une copie neuve n'a ni node_modules ni .env (ignorés par Git) : on relie le node_modules du projet et on copie
// ses fichiers .env, au lieu de réinstaller dans chaque copie (mémoire et disque du serveur).
import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { appendFileSync, copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, symlinkSync, statSync } from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { RACINE_PROJETS } from './securite.mjs';
import { NOM_PROJET } from './projets.mjs';

const executer = promisify(execFile);
export const DOSSIER_COPIES = '.worktrees';
const PREFIXE = 'dw-';
const NOM_COPIE = /^dw-[a-z0-9-]{1,40}-[0-9a-f]{6}$/;
const FICHIERS_ENV = ['.env', '.env.local', '.env.development', '.env.development.local', '.env.test', '.env.test.local'];

const git = async (dossier, args, delai = 60000) => (await executer('git', ['-C', dossier, ...args], { timeout: delai, maxBuffer: 4 * 1024 * 1024 })).stdout.trim();

// Accents retirés (« Deuxième » devient « deuxieme »), puis tout ce qui n'est ni lettre ni chiffre devient un tiret.
const nomDe = (titre) => String(titre || 'discussion').normalize('NFD').replace(/\p{M}/gu, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 24) || 'discussion';

/** Dossier racine d'un projet, s'il est un dépôt Git à lui (pas déjà une copie) avec au moins un commit. */
async function depotDe(dossier) {
  const gitDir = path.join(dossier, '.git');
  if (statSync(gitDir, { throwIfNoEntry: false })?.isDirectory() !== true) return null;
  try {
    const haut = await git(dossier, ['rev-parse', '--show-toplevel']);
    if (path.resolve(haut) !== path.resolve(dossier)) return null;
    await git(dossier, ['rev-parse', '--verify', 'HEAD']);
    return dossier;
  } catch {
    return null;
  }
}

/** `.worktrees/` hors du suivi Git du projet, sans toucher à son .gitignore (exclusion locale au serveur). */
function exclureCopies(dossier) {
  const fichier = path.join(dossier, '.git', 'info', 'exclude');
  const actuel = existsSync(fichier) ? readFileSync(fichier, 'utf8') : '';
  if (actuel.split(/\r?\n/).some((l) => l.trim() === `${DOSSIER_COPIES}/` || l.trim() === `/${DOSSIER_COPIES}/`)) return;
  mkdirSync(path.dirname(fichier), { recursive: true });
  appendFileSync(fichier, `${actuel && !actuel.endsWith('\n') ? '\n' : ''}# Copies de travail de Dev Workshop\n${DOSSIER_COPIES}/\n`);
}

/** Ce qui manque à une copie neuve pour tourner : node_modules (lien) et fichiers .env (copiés, droits gardés). */
function equiper(projet, copie) {
  const modules = path.join(projet, 'node_modules');
  const lien = path.join(copie, 'node_modules');
  if (existsSync(modules) && !lstatSync(lien, { throwIfNoEntry: false })) {
    symlinkSync(modules, lien, process.platform === 'win32' ? 'junction' : 'dir');
  }
  const copies = [];
  for (const f of FICHIERS_ENV) {
    const source = path.join(projet, f);
    if (statSync(source, { throwIfNoEntry: false })?.isFile() && !existsSync(path.join(copie, f))) {
      copyFileSync(source, path.join(copie, f));
      copies.push(f);
    }
  }
  return { modules: existsSync(lien), env: copies };
}

/**
 * Crée une copie de travail pour une discussion. Rend null si le projet n'est pas un dépôt Git utilisable (la
 * discussion travaille alors dans le projet, comme avant), sinon { chemin, branche, base, projet, equipement }.
 */
export async function creerCopie(dossierProjet, titre) {
  const projet = await depotDe(dossierProjet);
  if (!projet) return null;
  const id = randomBytes(3).toString('hex');
  const nom = `${PREFIXE}${nomDe(titre)}-${id}`;
  const chemin = path.join(projet, DOSSIER_COPIES, nom);
  const branche = `dw/${nomDe(titre)}-${id}`;
  exclureCopies(projet);
  mkdirSync(path.join(projet, DOSSIER_COPIES), { recursive: true });
  await git(projet, ['worktree', 'add', '-b', branche, chemin, 'HEAD']);
  const base = await git(chemin, ['rev-parse', '--short', 'HEAD']);
  const principale = await git(projet, ['rev-parse', '--abbrev-ref', 'HEAD']).catch(() => null);
  return { chemin, branche, base, principale, projet, equipement: equiper(projet, chemin) };
}

/** Le chemin désigne-t-il une copie de Dev Workshop d'un projet de la racine ? Rend { projet, nom } ou null. */
export function copieDuChemin(chemin) {
  const rel = path.relative(RACINE_PROJETS, path.resolve(String(chemin || ''))).split(path.sep);
  if (rel.length !== 3 || !NOM_PROJET.test(rel[0]) || rel[1] !== DOSSIER_COPIES || !NOM_COPIE.test(rel[2])) return null;
  return { projet: rel[0], nom: rel[2] };
}

/** Une copie existante décrite comme à sa création (discussion rouverte dans sa copie). Rend null si elle n'existe plus. */
export async function decrireCopie(chemin) {
  const c = copieDuChemin(chemin);
  if (!c || !existsSync(chemin)) return null;
  const projet = path.join(RACINE_PROJETS, c.projet);
  try {
    const branche = await git(chemin, ['rev-parse', '--abbrev-ref', 'HEAD']);
    const principale = await git(projet, ['rev-parse', '--abbrev-ref', 'HEAD']).catch(() => null);
    const base = principale ? await git(chemin, ['merge-base', 'HEAD', principale]).catch(() => null) : null;
    return { chemin, branche, base: base ? base.slice(0, 7) : null, principale, projet };
  } catch {
    return null;
  }
}

/** Copies de Dev Workshop présentes dans un projet (chemins), pour lister leurs discussions. */
export function copiesDuProjet(dossierProjet) {
  const dossier = path.join(dossierProjet, DOSSIER_COPIES);
  try {
    return readdirSync(dossier, { withFileTypes: true }).filter((d) => d.isDirectory() && NOM_COPIE.test(d.name)).map((d) => path.join(dossier, d.name));
  } catch {
    return [];
  }
}

/** État d'une copie : branche, changements non enregistrés, commits d'avance sur la branche de départ. */
export async function etatCopie(copie) {
  if (!existsSync(copie.chemin)) return { existe: false };
  const modifies = (await git(copie.chemin, ['status', '--porcelain']).catch(() => '')).split('\n').filter(Boolean).filter((l) => !/ node_modules$/.test(l) && !FICHIERS_ENV.some((f) => l.endsWith(` ${f}`)));
  const avance = copie.principale ? Number(await git(copie.chemin, ['rev-list', '--count', `${copie.principale}..HEAD`]).catch(() => 0)) : null;
  return { existe: true, modifies: modifies.length, avance };
}

/**
 * Ramène le travail de la copie dans la branche de départ du projet (fusion sans avance rapide, pour que le travail
 * de la discussion reste lisible dans l'historique). Refusé si la copie a des changements non enregistrés (ils ne
 * seraient pas ramenés) ou si le dossier du projet n'est pas propre ou a changé de branche (une autre discussion y
 * travaille peut-être).
 */
export async function ramenerCopie(copie) {
  const e = await etatCopie(copie);
  if (!e.existe) throw new Error('copie_absente');
  if (e.modifies) throw new Error('copie_non_enregistree');
  if (!e.avance) throw new Error('copie_rien_a_ramener');
  const sale = await git(copie.projet, ['status', '--porcelain', '--untracked-files=no']);
  if (sale) throw new Error('projet_non_propre');
  const branche = await git(copie.projet, ['rev-parse', '--abbrev-ref', 'HEAD']);
  if (branche !== copie.principale) throw new Error('projet_autre_branche');
  try {
    await git(copie.projet, ['merge', '--no-ff', '--no-edit', '-m', `Travail de la discussion (${copie.branche})`, copie.branche], 120000);
  } catch (err) {
    await git(copie.projet, ['merge', '--abort']).catch(() => {});
    throw new Error('fusion_conflit');
  }
  return { avance: e.avance };
}

/** Retire la copie (le dossier) ; sa branche reste, sauf si elle est déjà ramenée. Refusé avec du travail non enregistré. */
export async function supprimerCopie(copie, { forcer = false } = {}) {
  if (!copieDuChemin(copie.chemin)) throw new Error('copie_absente');
  const e = await etatCopie(copie);
  if (e.existe && e.modifies && !forcer) throw new Error('copie_non_enregistree');
  // Sans travail à elle, la copie ne contient que ce qu'on y a mis (lien node_modules, que « node_modules/ » du
  // .gitignore n'ignore pas car c'est un lien, et fichiers .env) : Git les compte comme non suivis et refuserait.
  if (e.existe) await git(copie.projet, ['worktree', 'remove', ...(forcer || !e.modifies ? ['--force'] : []), copie.chemin]);
  else await git(copie.projet, ['worktree', 'prune']).catch(() => {});
  // Branche déjà fusionnée : plus utile ; sinon on la garde (le travail n'est pas perdu).
  const fusionnee = await git(copie.projet, ['branch', '--merged', copie.principale || 'HEAD', '--list', copie.branche]).catch(() => '');
  if (fusionnee) await git(copie.projet, ['branch', '-d', copie.branche]).catch(() => {});
  return { brancheGardee: !fusionnee };
}
