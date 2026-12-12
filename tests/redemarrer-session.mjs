// Redémarrer UNE discussion bloquée, sans redémarrer le serveur (serveur/redemarrer-session.mjs) : même identifiant,
// fil gardé, tour coupé, demandes d'accord retirées, IA relancée (reprise de sa session pour le Claude du serveur,
// historique en consigne sinon), les autres discussions intactes, et elle répond de nouveau.
// Sans aucune vraie IA (tests/faux/ia.mjs).
//   node tests/redemarrer-session.mjs   (réglages dans un dossier temporaire à lui)
import { register } from 'node:module';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

process.env.DEVWORKSHOP_CONFIG = mkdtempSync(path.join(tmpdir(), 'dw-redemarrer-'));
process.env.DEVWORKSHOP_ROOT ||= mkdtempSync(path.join(tmpdir(), 'dw-projets-'));
register('./faux/crochet.mjs', import.meta.url);
const faux = await import('./faux/ia.mjs');
const { ouvrirSession, fermerSession, session } = await import('../serveur/sessions.mjs');
const { redemarrerSession } = await import('../serveur/redemarrer-session.mjs');
const { ordresSessions } = await import('../serveur/ordres-sessions.mjs');

const bilan = [];
const noter = (nom, ok, detail = '') => {
  bilan.push(Boolean(ok));
  console.log(`${ok ? 'OK  ' : 'ÉCHEC'} ${nom}${detail ? ' — ' + detail : ''}`);
};
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const refus = async (f) => {
  try { await f(); return null; } catch (e) { return e.message; }
};
const dossier = path.join(process.env.DEVWORKSHOP_ROOT, 'chantier');
mkdirSync(dossier, { recursive: true });
const ID = '33333333-3333-4333-8333-333333333333';

// Une IA bloquée : elle se met au travail et ne finit jamais.
const bloquee = (_t, recevoir) => recevoir({ t: 'etat', occupe: true });
const repond = faux.repondre('Je suis de retour.');
const texteDe = (s) => s.journal.filter((e) => e.t === 'assistant').map((e) => e.blocs[0].texte);
const infos = (s) => s.journal.filter((e) => e.t === 'info' && e.code === 'discussion_redemarree');

// 1. Le Claude du serveur, bloqué en plein tour, avec une demande d'accord à l'écran.
{
  faux.comportements.defaut = bloquee;
  const s = await ouvrirSession({ compte: faux.compte('defaut'), dossier, mode: 'default', reprise: ID });
  const autre = await ouvrirSession({ compte: faux.compte('perso'), dossier, mode: 'default' });
  const recus = [];
  s.abonnes.add((e) => recus.push(e));
  s.emettre({ t: 'utilisateur', texte: 'Ajoute la page des devis.' });
  s.pilote.envoyer('Ajoute la page des devis.');
  await pause(30);
  s.emettre({ t: 'permission', id: 'p1', outil: 'Bash' });
  noter('avant : au travail, une demande d’accord en attente', s.etat.occupe && s.attente.size === 1);
  const fermeturesAvant = faux.fermetures.length;
  const ouverturesAvant = faux.ouvertures.length;
  await redemarrerSession(s.id);
  noter('même discussion (même identifiant), toujours ouverte', session(s.id) === s && !s.etat.ferme);
  noter('l’IA bloquée est arrêtée', faux.fermetures.slice(fermeturesAvant).join() === 'defaut', faux.fermetures.slice(fermeturesAvant).join());
  const nouvelle = faux.ouvertures.slice(ouverturesAvant);
  noter('relancée en reprenant sa session Claude Code', nouvelle.length === 1 && nouvelle[0].compte === 'defaut' && nouvelle[0].reprise === ID, JSON.stringify(nouvelle.map((o) => o.reprise)));
  noter('plus « au travail »', s.etat.occupe === false);
  noter('demande d’accord retirée de l’écran', s.attente.size === 0 && recus.some((e) => e.t === 'permission_fin' && e.id === 'p1'));
  noter('fil gardé, et une ligne « redémarrée, tour coupé »', s.journal.some((e) => e.t === 'utilisateur' && /devis/.test(e.texte)) && infos(s).length === 1 && infos(s)[0].coupe === true);
  noter('écrans rejoués', recus.some((e) => e.t === 'rejouer' || e.t === 'info'));
  noter('l’autre discussion n’est pas touchée', !faux.fermetures.slice(fermeturesAvant).includes('perso') && !autre.etat.ferme);
  faux.comportements.defaut = repond;
  s.pilote.envoyer('Tu es là ?');
  await pause(50);
  noter('elle répond de nouveau', texteDe(s).includes('Je suis de retour.'), JSON.stringify(texteDe(s)));
  fermerSession(s.id);
  fermerSession(autre.id);
}

// 2. Un autre compte (pas de session Claude Code à reprendre) : relancé avec l'historique en consigne.
{
  faux.comportements.perso = bloquee;
  const s = await ouvrirSession({ compte: faux.compte('perso'), dossier, mode: 'default' });
  s.emettre({ t: 'utilisateur', texte: 'Corrige le panier.' });
  s.pilote.envoyer('Corrige le panier.');
  await pause(30);
  const ouverturesAvant = faux.ouvertures.length;
  await redemarrerSession(s.id);
  const nouvelle = faux.ouvertures.slice(ouverturesAvant);
  noter('autre compte : relancé, même compte', nouvelle.length === 1 && nouvelle[0].compte === 'perso' && s.compte === 'perso');
  noter('… avec l’historique et la raison en consigne', /vient de redémarrer cette conversation/.test(nouvelle[0]?.consigne) && /Corrige le panier/.test(nouvelle[0]?.consigne));
  noter('… plus « au travail », ligne « tour coupé »', s.etat.occupe === false && infos(s).at(-1)?.coupe === true);
  faux.comportements.perso = repond;
  s.pilote.envoyer('Alors ?');
  await pause(50);
  noter('… et répond de nouveau', texteDe(s).includes('Je suis de retour.'));
  fermerSession(s.id);
}

// 3. Plusieurs IA : la même équipe repart.
{
  const participants = [{ compte: faux.compte('perso'), nom: 'Perso' }, { compte: faux.compte('gpt'), nom: 'GPT' }];
  const s = await ouvrirSession({ participants, dossier, mode: 'default' });
  const ouverturesAvant = faux.ouvertures.length;
  await redemarrerSession(s.id);
  await pause(50);
  noter('plusieurs IA : la même équipe, même discussion', JSON.stringify(s.participants) === '["Perso","GPT"]' && session(s.id) === s);
  noter('… ligne « redémarrée » sans « tour coupé » (elle ne travaillait pas)', infos(s).at(-1)?.coupe === false);
  noter('… ses IA relancées au besoin (aucune ouverte en double)', faux.ouvertures.slice(ouverturesAvant).length <= 2);
  fermerSession(s.id);
}

// 4. L'orchestre du Claude du serveur : la cheffe reprend sa session.
{
  const s = await ouvrirSession({ compte: faux.compte('defaut'), dossier, mode: 'default', orchestre: true, reprise: ID });
  const ouverturesAvant = faux.ouvertures.length;
  await redemarrerSession(s.id);
  const nouvelle = faux.ouvertures.slice(ouverturesAvant);
  noter('orchestre : la cheffe reprend sa session', s.orchestre && nouvelle.some((o) => o.compte === 'defaut' && o.reprise === ID), JSON.stringify(nouvelle.map((o) => [o.compte, o.reprise])));
  fermerSession(s.id);
}

// 5. Refus : deux redémarrages à la fois, discussion inconnue ; l'ordre de l'écran.
{
  faux.comportements.defaut = bloquee;
  const s = await ouvrirSession({ compte: faux.compte('defaut'), dossier, mode: 'default', reprise: ID });
  const premier = redemarrerSession(s.id);
  noter('un 2e redémarrage pendant le 1er : refusé', (await refus(() => redemarrerSession(s.id))) === 'redemarrage_en_cours');
  await premier;
  noter('discussion inconnue : refusée', (await refus(() => redemarrerSession('44444444-4444-4444-8444-444444444444'))) === 'session_inconnue');
  let general = 0;
  const ordres = ordresSessions(() => {}, () => { general += 1; }, () => {}, () => {});
  await ordres.redemarrer_session({ session: s.id });
  noter('ordre de l’écran : redémarrée, barre mise à jour', infos(s).length === 2 && general === 1);
  fermerSession(s.id);
}

const echecs = bilan.filter((x) => !x).length;
console.log(`${bilan.length - echecs}/${bilan.length} vérifications réussies.`);
process.exit(echecs);
