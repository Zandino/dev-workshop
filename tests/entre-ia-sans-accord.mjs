// Entre IA, rien ne te demande d'accord (entre-discussions.mjs, « accordAuto ») : de bout en bout, avec les vraies
// discussions (sessions.mjs), le relais et le salon, sur de fausses IA (tests/faux/ia.mjs) qui demandent un accord
// comme Claude. Un message venu d'une autre discussion est traité, ses demandes d'accord passent d'elles-mêmes, sans
// carte ni main levée, et la réponse revient à l'envoyeuse ; pendant un de tes tours, la demande te revient.
//   node tests/entre-ia-sans-accord.mjs   (réglages dans un dossier temporaire à lui)
import { register } from 'node:module';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

process.env.DEVWORKSHOP_CONFIG = mkdtempSync(path.join(tmpdir(), 'dw-sans-accord-'));
process.env.DEVWORKSHOP_ROOT ||= mkdtempSync(path.join(tmpdir(), 'dw-projets-'));
process.env.DEVWORKSHOP_FAUX_MEMOIRE_LIBRE = '1';
register('./faux/crochet.mjs', import.meta.url);
const faux = await import('./faux/ia.mjs');
const { ouvrirSession, fermerSession } = await import('../serveur/sessions.mjs');
const { envoyerMessage } = await import('../serveur/entre-discussions.mjs');

const bilan = [];
const noter = (nom, ok, detail = '') => {
  bilan.push(Boolean(ok));
  console.log(`${ok ? 'OK  ' : 'ÉCHEC'} ${nom}${detail ? ' — ' + detail : ''}`);
};
const attendre = async (f, ms = 3000) => {
  for (const fin = Date.now() + ms; Date.now() < fin; await new Promise((r) => setTimeout(r, 20))) if (f()) return true;
  return false;
};
const dossier = path.join(process.env.DEVWORKSHOP_ROOT, 'chantier');
mkdirSync(dossier, { recursive: true });
faux.faux.echoUtilisateur = true; // comme Claude : la demande revient au fil (elle compte les tours)

const fin = (recevoir, texte) => {
  recevoir({ t: 'assistant', blocs: [{ type: 'texte', texte }] });
  recevoir({ t: 'tour', ok: true, motif: 'success', dureeMs: 10, appels: 1, modeles: [] }); // fin de tour (le salon l'attend)
  recevoir({ t: 'etat', occupe: false });
};
// L'envoyeuse : elle note les réponses reçues.
faux.comportements.gemini = (texte, recevoir) => fin(recevoir, 'Merci, noté.');
// Chaque IA demande un accord pour lancer les essais, puis dit ce qui a été décidé.
const demandeUnAccord = (nom) => async (texte, recevoir, o) => {
  recevoir({ t: 'etat', occupe: true });
  if (/Phase de concertation/.test(texte)) return fin(recevoir, `${nom} prend les essais. ACCORD_VALIDE`);
  const decision = await o.demanderAccord('Bash', { command: 'npm test' });
  fin(recevoir, `${nom} : essais (${decision})`);
};
const permissions = (s) => s.journal.filter((e) => e.t === 'permission');
const recuParA = () => faux.envois.filter((e) => e.compte === 'gemini').map((e) => e.texte).join('\n');

const A = await ouvrirSession({ compte: faux.compte('gemini'), dossier, mode: 'default' });

// 1. Une discussion seule, en mode manuel (le Claude du serveur, par le relais).
{
  faux.comportements.defaut = demandeUnAccord('Claude');
  const B = await ouvrirSession({ compte: faux.compte('defaut'), dossier, mode: 'default' });
  B.titre = 'Bêta';
  const alertes = [];
  B.abonnes.add((e) => alertes.push(e));
  const r = envoyerMessage({ session: A.id }, { id: B.id, message: 'Lance les essais du panier.' });
  noter('message remis, traité tout de suite', /le traite maintenant/.test(r), r);
  await attendre(() => /Claude : essais/.test(recuParA()));
  noter('sa demande d’accord est passée d’elle-même', B.journal.some((e) => e.t === 'assistant' && /Claude : essais \(autoriser\)/.test(e.blocs[0].texte)));
  noter('… sans carte à l’écran ni main levée', !permissions(B).length && !alertes.some((e) => e.t === 'permission') && !B.attente.size);
  noter('la réponse revient à l’envoyeuse', /Claude : essais \(autoriser\)/.test(recuParA()));
  // Ta demande à toi : l'accord te revient.
  B.pilote.envoyer('Relance les essais.');
  await attendre(() => B.attente.size === 1);
  const carte = permissions(B).at(-1);
  noter('pendant un de tes tours : la carte d’accord t’attend', B.attente.size === 1 && carte?.outil === 'Bash');
  B.pilote.repondrePermission(carte.id, { decision: 'refuser' });
  await attendre(() => !B.etat.occupe);
  noter('… et ta réponse est celle qui compte', B.journal.some((e) => e.t === 'assistant' && /Claude : essais \(refuser\)/.test(e.blocs[0].texte)) && !B.attente.size);
  fermerSession(B.id);
}

// 2. Un salon à deux IA, en mode manuel : chacune demande un accord pendant l'exécution.
{
  faux.comportements.perso = demandeUnAccord('Perso');
  faux.comportements.gpt = demandeUnAccord('GPT');
  const participants = [{ compte: faux.compte('perso'), nom: 'Perso' }, { compte: faux.compte('gpt'), nom: 'GPT' }];
  const C = await ouvrirSession({ participants, dossier, mode: 'default' });
  C.titre = 'Gamma';
  const avant = recuParA().length;
  envoyerMessage({ session: A.id }, { id: C.id, message: 'Répartissez-vous les essais.' });
  const revenue = await attendre(() => /Perso : essais/.test(recuParA().slice(avant)) && /GPT : essais/.test(recuParA().slice(avant)), 5000);
  noter('salon : les demandes d’accord des deux IA sont passées d’elles-mêmes', revenue && /Perso : essais \(autoriser\)/.test(recuParA()) && /GPT : essais \(autoriser\)/.test(recuParA()), recuParA().slice(avant, avant + 300));
  noter('… sans carte ni attente', !permissions(C).length && !C.attente.size);
  fermerSession(C.id);
}

fermerSession(A.id);
const echecs = bilan.filter((x) => !x).length;
console.log(`${bilan.length - echecs}/${bilan.length} vérifications réussies.`);
process.exit(echecs);
