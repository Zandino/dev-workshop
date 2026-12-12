// Écran de la « Méthode de travail » (serveur/methode.mjs) : le panneau des réglages du serveur, le bloc « Méthode »
// des réglages d'un projet (réglages propres, commandes, copies de travail, tickets), et le bandeau de la
// discussion affichée (sa copie Git, son environnement d'essai, la vérification en cours).
import { h, notifier, entetePanneau } from './dom.js';
import { t, ajouterTextes, aTexte } from './i18n.js';
import { dire, ecouter } from './canal.js';

ajouterTextes({
  fr: {
    methode: 'Méthode de travail', methode_titre: 'Méthode de travail',
    methode_aide: 'Comment les discussions travaillent dans tes projets. Les défauts marchent sans rien régler ; chaque projet peut avoir ses propres réglages (réglages du projet), et son dépôt peut en proposer à toute l’équipe (.devworkshop/methode.json), mais seulement plus prudents.',
    methode_defauts: 'Revenir aux défauts', methode_enregistree: 'Méthode enregistrée.', methode_defaut_marque: '(défaut)',
    methode_comme_serveur: 'Comme le serveur ({v})', methode_projet: 'Méthode de ce projet',
    methode_projet_aide: 'Ce qui est laissé « comme le serveur » suit la méthode générale. Les commandes ne sont jamais lues dans le dépôt : seulement ici.',
    methode_depot: 'Le dépôt de ce projet propose aussi : {liste}.', methode_cmd_dev: 'Commande du serveur de développement ({port} = port choisi)', methode_cmd_tests: 'Commande d’essais (niveau « complet » seulement)',
    m_copies: 'Copie Git par discussion', m_copies_aide: 'Chaque discussion qui modifie le projet travaille dans sa propre copie (sa branche, rangée à part, hors du dossier du projet) : elles ne se marchent plus dessus.',
    m_copies_jamais: 'Jamais', m_copies_plusieurs: 'Dès qu’une autre discussion y travaille', m_copies_toujours: 'Toujours',
    m_environnement: 'Environnement d’essai', m_environnement_aide: 'Le serveur de développement du projet, lancé pour une discussion (dans sa copie), visible dans Dev Workshop avec son rechargement à chaud.',
    m_environnement_non: 'Désactivé', m_environnement_demande: 'Sur demande (bouton)', m_environnement_auto: 'Aussi pour la vérification (commande déjà acceptée)',
    m_verification: 'Vérification en fin de tour', m_verification_aide: 'Quand l’IA a modifié des fichiers, Dev Workshop charge la page d’essai (erreurs, requêtes en échec, capture) et lui renvoie les problèmes.',
    m_verification_aucun: 'Aucune', m_verification_leger: 'Légère : la page seulement', m_verification_complet: 'Complète : la page et la commande d’essais',
    m_corrections: 'Corrections automatiques par demande', m_pages: 'Pages à vérifier (chemins, séparés par des virgules)',
    m_preuves: 'Preuves gardées', m_preuves_rien: 'Rien', m_preuves_captures: 'Captures d’écran', m_preuves_video: 'Vidéo du passage',
    m_competences: 'Compétences du projet', m_competences_aide: 'Un problème corrigé qui risque de revenir devient une compétence (.claude/skills/ du dépôt), donnée à toutes les IA.',
    m_competences_jamais: 'Jamais', m_competences_proposer: 'L’IA propose, tu valides', m_competences_auto: 'L’IA les écrit seule',
    m_suiviPr: 'Suivi des PR', m_suiviPr_aide: 'La PR de la branche d’une copie est suivie : commentaires et essais de CI en échec.',
    m_suiviPr_non: 'Non', m_suiviPr_prevenir: 'Prévenir dans la discussion', m_suiviPr_corriger: 'L’IA traite les retours (pousser reste soumis à ton accord)',
    m_modeles: 'Choix des modèles (orchestre)', m_modeles_econome: 'Économe', m_modeles_equilibre: 'Équilibré', m_modeles_meilleur: 'La qualité d’abord',
    m_maxEnvironnements: 'Environnements en même temps, au plus', m_arretMinutes: 'Arrêt d’un environnement après (minutes sans visite)', m_tickets: 'Tickets traités d’un coup, au plus',
    copies_titre: 'Copies de travail', copies_vide: 'Aucune copie de travail dans ce projet.', copies_charger: 'Voir les copies',
    copie_ligne: '{branche} · {modifies} changement(s) non enregistré(s) · {avance} commit(s) d’avance sur {principale}',
    copie_effacer: 'Supprimer', copie_effacer_force: 'Cette copie a du travail non enregistré : le supprimer quand même ?',
    tickets_titre: 'Tickets GitHub', tickets_bouton: 'Traiter des tickets…', tickets_aide: 'Une discussion par ticket choisi (au plus {n}), chacune dans sa propre copie, avec l’IA choisie en haut de l’écran.',
    tickets_vide: 'Aucun ticket ouvert.', tickets_lancer: 'Ouvrir les discussions', tickets_ouverts: '{n} discussion(s) ouverte(s) pour les tickets.', tickets_echecs: 'Pas ouverts : {liste}.',
    bandeau_copie: 'Copie de travail · branche {branche} (partie de {principale} @ {base})', bandeau_etat: 'État',
    bandeau_ramener: 'Ramener dans {principale}', bandeau_supprimer: 'Supprimer la copie', bandeau_supprimer_ok: 'Fermer la discussion et supprimer sa copie ? (La branche reste si son travail n’a pas été ramené.)',
    bandeau_copie_etat: '{modifies} changement(s) non enregistré(s), {avance} commit(s) d’avance',
    env_bouton: 'Environnement d’essai', env_commande: 'Commande à lancer dans le dossier de la discussion', env_lancer: 'Lancer',
    env_lancer_aide: 'Lancée telle quelle sur le serveur, puis retenue pour ce projet (elle pourra repartir seule pour la vérification si la méthode le permet).',
    env_aucune: 'Aucune commande devinée (pas de package.json avec « dev » ou « start ») : écris-la.', env_desactive: 'Environnement d’essai désactivé par la méthode de ce projet.',
    env_demarrage: 'Démarrage…', env_pret: 'Prêt', env_arrete: 'Arrêté{code}', env_afficher: 'Afficher', env_dehors: 'Ouvrir dans le navigateur', env_journal: 'Journal', env_arreter: 'Arrêter', env_relancer: 'Relancer',
    env_recharger: 'Recharger', verif_en_cours: 'Vérification…',
    verif_ok: 'Vérifié : la page se charge sans erreur', verif_probleme: 'Vérification : problème trouvé', verif_rien: 'Vérification : rien à vérifier',
    verif_essais_ok: 'Essais réussis ({commande})', verif_essais_ko: 'Essais en échec ({commande}, code {code})',
    verif_saut_pas_d_environnement: 'pas d’environnement d’essai lancé', verif_saut_pas_de_commande: 'aucune commande de développement acceptée pour ce projet',
    verif_saut_navigateur_absent: 'pas de navigateur sur le serveur', verif_saut_memoire_pages: 'mémoire trop juste pour le navigateur', verif_saut_memoire_essais: 'mémoire trop juste pour les essais',
    verif_sauts: 'Non vérifié : {liste}.', verif_video: 'Vidéo : {chemin}', verif_capture_vue: 'Capture gardée dans .devworkshop/preuves/',
    message_verification: 'Vérification automatique (Dev Workshop)', message_pr: 'Retours sur {titre} (GitHub)', message_ticket: '{titre} (GitHub), confié par Dev Workshop',
    info_copie: 'Cette discussion travaille dans sa propre copie : {dossier}, branche {branche}, partie de {principale} @ {base}.',
    info_copie_absente: 'La copie de travail de cette discussion (branche {branche}) n’existe plus : elle reprend dans le dossier du projet.',
    info_copie_ramenee: 'Travail ramené dans {principale} ({n} commit(s) de {branche}).',
    info_pr_suivie: 'PR #{numero} suivie : ses commentaires et ses essais de CI seront signalés ici.',
    info_pr_retours: 'PR #{numero} : {n} nouveau(x) commentaire(s).', info_pr_retours_ci: 'PR #{numero} : {n} nouveau(x) commentaire(s), essais de CI en échec : {echecs}.', info_pr_fusionnee: 'PR #{numero} fusionnée.', info_pr_fermee: 'PR #{numero} fermée.',
    refus_pas_de_copie: 'Cette discussion ne travaille pas dans une copie.', refus_copie_absente: 'Cette copie n’existe plus.',
    refus_copie_non_enregistree: 'La copie a des changements non enregistrés : demande d’abord à l’IA de les enregistrer (commit).',
    refus_copie_rien_a_ramener: 'Rien à ramener : la copie n’a pas de commit de plus que le projet.', refus_projet_non_propre: 'Le dossier du projet a des changements en cours : rien n’a été fusionné.',
    refus_projet_autre_branche: 'Le dossier du projet n’est plus sur sa branche de départ : rien n’a été fusionné.', refus_fusion_conflit: 'Conflit en ramenant le travail : rien n’a changé dans le projet. Demande à l’IA de mettre sa branche à jour.',
    refus_projet_occupe: 'Une discussion travaille dans le dossier du projet : attends la fin de son tour pour y ramener le travail.',
    refus_copie_utilisee: 'Une discussion ouverte travaille dans cette copie.', refus_discussion_occupee: 'La discussion travaille : attends la fin de son tour.',
    refus_environnement_desactive: 'Environnement d’essai désactivé par la méthode de ce projet.', refus_environnement_sans_commande: 'Pas de commande à lancer.', refus_commande_invalide: 'Commande invalide (une seule ligne).',
    refus_trop_d_environnements: 'Trop d’environnements en même temps : arrête-en un.', refus_aucun_port_libre: 'Aucun port libre pour l’environnement.',
    refus_tickets_indisponibles: 'Tickets illisibles : ce projet a-t-il un dépôt GitHub, et l’outil gh est-il connecté sur le serveur ?', refus_aucun_ticket: 'Choisis au moins un ticket.',
    refus_tickets_sans_outils: 'Une IA par API, sans outils, ne peut pas traiter un ticket.', refus_tickets_sans_git: 'Ce projet n’est pas un dépôt Git.',
  },
  en: {
    methode: 'Working method', methode_titre: 'Working method',
    methode_aide: 'How conversations work in your projects. The defaults work as they are; each project can have its own settings (project settings), and its repository can suggest some to the whole team (.devworkshop/methode.json), but only more cautious ones.',
    methode_defauts: 'Back to defaults', methode_enregistree: 'Working method saved.', methode_defaut_marque: '(default)',
    methode_comme_serveur: 'Like the server ({v})', methode_projet: 'This project’s working method',
    methode_projet_aide: 'What is left “like the server” follows the general method. Commands are never read from the repository: only here.',
    methode_depot: 'This project’s repository also suggests: {liste}.', methode_cmd_dev: 'Dev server command ({port} = chosen port)', methode_cmd_tests: 'Test command (“full” level only)',
    m_copies: 'A Git copy per conversation', m_copies_aide: 'Each conversation that changes the project works in its own copy (its own branch, kept apart, outside the project folder): they no longer step on each other.',
    m_copies_jamais: 'Never', m_copies_plusieurs: 'As soon as another conversation works there', m_copies_toujours: 'Always',
    m_environnement: 'Test environment', m_environnement_aide: 'The project’s dev server, started for a conversation (in its copy), shown in Dev Workshop with hot reload.',
    m_environnement_non: 'Off', m_environnement_demande: 'On request (button)', m_environnement_auto: 'Also for the check (command already accepted)',
    m_verification: 'End-of-turn check', m_verification_aide: 'When the AI changed files, Dev Workshop loads the test page (errors, failed requests, screenshot) and sends the problems back to it.',
    m_verification_aucun: 'None', m_verification_leger: 'Light: the page only', m_verification_complet: 'Full: the page and the test command',
    m_corrections: 'Automatic fixes per request', m_pages: 'Pages to check (paths, comma-separated)',
    m_preuves: 'Evidence kept', m_preuves_rien: 'Nothing', m_preuves_captures: 'Screenshots', m_preuves_video: 'Video of the run',
    m_competences: 'Project skills', m_competences_aide: 'A fixed problem that may come back becomes a skill (.claude/skills/ in the repository), given to every AI.',
    m_competences_jamais: 'Never', m_competences_proposer: 'The AI suggests, you approve', m_competences_auto: 'The AI writes them itself',
    m_suiviPr: 'PR follow-up', m_suiviPr_aide: 'The PR of a copy’s branch is followed: comments and failing CI checks.',
    m_suiviPr_non: 'No', m_suiviPr_prevenir: 'Tell me in the conversation', m_suiviPr_corriger: 'The AI handles the feedback (pushing still needs your approval)',
    m_modeles: 'Model choice (orchestra)', m_modeles_econome: 'Thrifty', m_modeles_equilibre: 'Balanced', m_modeles_meilleur: 'Quality first',
    m_maxEnvironnements: 'Environments at once, at most', m_arretMinutes: 'Stop an environment after (minutes without a visit)', m_tickets: 'Issues handled at once, at most',
    copies_titre: 'Working copies', copies_vide: 'No working copy in this project.', copies_charger: 'Show copies',
    copie_ligne: '{branche} · {modifies} unsaved change(s) · {avance} commit(s) ahead of {principale}',
    copie_effacer: 'Remove', copie_effacer_force: 'This copy has unsaved work: remove it anyway?',
    tickets_titre: 'GitHub issues', tickets_bouton: 'Handle issues…', tickets_aide: 'One conversation per chosen issue (at most {n}), each in its own copy, with the AI chosen at the top of the screen.',
    tickets_vide: 'No open issue.', tickets_lancer: 'Open the conversations', tickets_ouverts: '{n} conversation(s) opened for the issues.', tickets_echecs: 'Not opened: {liste}.',
    bandeau_copie: 'Working copy · branch {branche} (from {principale} @ {base})', bandeau_etat: 'Status',
    bandeau_ramener: 'Bring into {principale}', bandeau_supprimer: 'Remove the copy', bandeau_supprimer_ok: 'Close the conversation and remove its copy? (The branch stays if its work was not brought back.)',
    bandeau_copie_etat: '{modifies} unsaved change(s), {avance} commit(s) ahead',
    env_bouton: 'Test environment', env_commande: 'Command to run in the conversation’s folder', env_lancer: 'Start',
    env_lancer_aide: 'Run as is on the server, then kept for this project (it may start again by itself for the check if the method allows it).',
    env_aucune: 'No command guessed (no package.json with “dev” or “start”): type it.', env_desactive: 'Test environment turned off by this project’s method.',
    env_demarrage: 'Starting…', env_pret: 'Ready', env_arrete: 'Stopped{code}', env_afficher: 'Show', env_dehors: 'Open in the browser', env_journal: 'Log', env_arreter: 'Stop', env_relancer: 'Start again',
    env_recharger: 'Reload', verif_en_cours: 'Checking…',
    verif_ok: 'Checked: the page loads without errors', verif_probleme: 'Check: problem found', verif_rien: 'Check: nothing to check',
    verif_essais_ok: 'Tests passed ({commande})', verif_essais_ko: 'Tests failed ({commande}, code {code})',
    verif_saut_pas_d_environnement: 'no test environment running', verif_saut_pas_de_commande: 'no accepted dev command for this project',
    verif_saut_navigateur_absent: 'no browser on the server', verif_saut_memoire_pages: 'too little memory for the browser', verif_saut_memoire_essais: 'too little memory for the tests',
    verif_sauts: 'Not checked: {liste}.', verif_video: 'Video: {chemin}', verif_capture_vue: 'Screenshot kept in .devworkshop/preuves/',
    message_verification: 'Automatic check (Dev Workshop)', message_pr: 'Feedback on {titre} (GitHub)', message_ticket: '{titre} (GitHub), handed over by Dev Workshop',
    info_copie: 'This conversation works in its own copy: {dossier}, branch {branche}, from {principale} @ {base}.',
    info_copie_absente: 'This conversation’s working copy (branch {branche}) no longer exists: it continues in the project folder.',
    info_copie_ramenee: 'Work brought into {principale} ({n} commit(s) from {branche}).',
    info_pr_suivie: 'PR #{numero} followed: its comments and CI checks will be reported here.',
    info_pr_retours: 'PR #{numero}: {n} new comment(s).', info_pr_retours_ci: 'PR #{numero}: {n} new comment(s), failing CI checks: {echecs}.', info_pr_fusionnee: 'PR #{numero} merged.', info_pr_fermee: 'PR #{numero} closed.',
    refus_pas_de_copie: 'This conversation does not work in a copy.', refus_copie_absente: 'This copy no longer exists.',
    refus_copie_non_enregistree: 'The copy has unsaved changes: first ask the AI to commit them.',
    refus_copie_rien_a_ramener: 'Nothing to bring back: the copy has no commit beyond the project.', refus_projet_non_propre: 'The project folder has changes in progress: nothing was merged.',
    refus_projet_autre_branche: 'The project folder is no longer on its starting branch: nothing was merged.', refus_fusion_conflit: 'Conflict while bringing the work back: nothing changed in the project. Ask the AI to update its branch.',
    refus_projet_occupe: 'A conversation is working in the project folder: wait for its turn to end before bringing the work in.',
    refus_copie_utilisee: 'An open conversation works in this copy.', refus_discussion_occupee: 'The conversation is working: wait for its turn to end.',
    refus_environnement_desactive: 'Test environment turned off by this project’s method.', refus_environnement_sans_commande: 'No command to run.', refus_commande_invalide: 'Invalid command (one line).',
    refus_trop_d_environnements: 'Too many environments at once: stop one.', refus_aucun_port_libre: 'No free port for the environment.',
    refus_tickets_indisponibles: 'Issues unreadable: does this project have a GitHub repository, and is gh signed in on the server?', refus_aucun_ticket: 'Choose at least one issue.',
    refus_tickets_sans_outils: 'An API AI, without tools, cannot handle an issue.', refus_tickets_sans_git: 'This project is not a Git repository.',
  },
});

/** Réglages montrés, dans l'ordre : [clé, 'choix' | 'nombre' | 'texte']. */
const CHAMPS = [
  ['copies', 'choix'], ['environnement', 'choix'], ['verification', 'choix'], ['corrections', 'nombre'], ['pages', 'texte'],
  ['preuves', 'choix'], ['competences', 'choix'], ['suiviPr', 'choix'], ['modeles', 'choix'],
  ['maxEnvironnements', 'nombre'], ['arretMinutes', 'nombre'], ['tickets', 'nombre'],
];
const AIDES = new Set(['copies', 'environnement', 'verification', 'competences', 'suiviPr']);
const libelleValeur = (k, v) => (Array.isArray(v) ? v.join(', ') : typeof v === 'number' ? String(v) : t(`m_${k}_${v}`));

let session = () => null;
let vue = null; // dernière vue « methode » reçue (serveur ou projet)
let blocProjet = null; // bloc des réglages du projet affiché, avec son projet

// --- Formulaire commun (serveur : valeur ; projet : « comme le serveur » ou une valeur)
function champ(k, genre, v, { projet, base }) {
  let el;
  if (genre === 'choix') {
    const options = (projet ? [h('option', { value: '' }, t('methode_comme_serveur', { v: libelleValeur(k, base[k]) }))] : [])
      .concat(vue.choix[k].map((x) => h('option', { value: x }, `${t(`m_${k}_${x}`)}${!projet && x === vue.defaut[k] ? ` ${t('methode_defaut_marque')}` : ''}`)));
    el = h('select', { dataset: { cle: k } }, options);
    el.value = v ?? '';
  } else if (genre === 'nombre') {
    const [min, max] = vue.nombres[k];
    el = h('input', { type: 'number', min, max, step: 1, dataset: { cle: k }, placeholder: projet ? String(base[k]) : String(vue.defaut[k]) });
    el.value = v ?? '';
  } else {
    el = h('input', { type: 'text', maxLength: 300, dataset: { cle: k }, placeholder: (projet ? base[k] : vue.defaut[k]).join(', ') });
    el.value = Array.isArray(v) ? v.join(', ') : '';
  }
  return h('label.champ-methode', {}, h('span', {}, t(`m_${k}`)), el, AIDES.has(k) ? h('small.aide', {}, t(`m_${k}_aide`)) : null);
}

function lireChamps(racine) {
  const r = {};
  for (const el of racine.querySelectorAll('[data-cle]')) {
    const v = el.value.trim();
    if (!v) continue;
    r[el.dataset.cle] = el.type === 'number' ? Number(v) : v;
  }
  return r;
}

// --- Panneau du serveur
const panneau = () => document.getElementById('panneau-methode');
const fermer = () => { panneau().hidden = true; };

function dessinerPanneau() {
  const base = { ...vue.defaut, ...vue.serveur };
  const corps = h('div.champs-methode', {}, CHAMPS.map(([k, g]) => champ(k, g, vue.serveur[k] ?? (g === 'choix' ? vue.defaut[k] : undefined), { projet: false, base })));
  panneau().replaceChildren(h('div.boite', {},
    entetePanneau({ titre: t('methode_titre'), sous: t('sous_methode'), icone: 'reglages', teinte: 'violet', fermer }),
    h('p.aide', {}, t('methode_aide')),
    corps,
    h('div.rangee', {},
      h('button.principal', { type: 'button', onclick: () => {
        // Seul ce qui s'écarte des défauts est gardé : un défaut amélioré plus tard profite à tous.
        const saisie = Object.fromEntries(Object.entries(lireChamps(corps)).filter(([k, v]) => String(v) !== String(Array.isArray(vue.defaut[k]) ? vue.defaut[k].join(', ') : vue.defaut[k])));
        dire({ t: 'methode_enregistrer', portee: 'serveur', reglages: saisie });
      } }, t('enregistrer')),
      h('button.discret', { type: 'button', onclick: () => dire({ t: 'methode_enregistrer', portee: 'serveur', reglages: {} }) }, t('methode_defauts')))));
}

export function ouvrirMethode() {
  panneau().hidden = false;
  panneau().replaceChildren(h('div.boite', {}, h('p.aide', {}, '…')));
  dire({ t: 'methode_lire' });
}

// --- Bloc du projet (dans ses réglages)
/** Le bloc « Méthode de ce projet », qui se remplit tout seul ; à placer dans le panneau du projet. */
export function blocMethodeProjet(nom) {
  const bloc = h('section.bloc-projet.bloc-methode', {}, h('h3', {}, t('methode_projet')), h('p.aide', {}, '…'));
  blocProjet = { nom, bloc };
  dire({ t: 'methode_lire', projet: nom });
  return bloc;
}

function dessinerBlocProjet(v) {
  if (!blocProjet || blocProjet.nom !== v.projet || !blocProjet.bloc.isConnected) return;
  const base = { ...v.defaut, ...v.serveur };
  const corps = h('div.champs-methode', {}, CHAMPS.map(([k, g]) => champ(k, g, v.personne[k], { projet: true, base })));
  const dev = h('input', { type: 'text', maxLength: 300, spellcheck: false, placeholder: 'npm run dev -- --port {port}' });
  dev.value = v.commandes.dev || '';
  const tests = h('input', { type: 'text', maxLength: 300, spellcheck: false, placeholder: 'npm test' });
  tests.value = v.commandes.tests || '';
  const depot = Object.entries(v.depot || {}).map(([k, x]) => `${t(`m_${k}`)} : ${libelleValeur(k, x)}`);
  const copies = h('div.liste-copies', {}, h('button.discret', { type: 'button', onclick: () => dire({ t: 'copies_lister', projet: v.projet }) }, t('copies_charger')));
  const tickets = h('div.liste-tickets', {}, h('button', { type: 'button', onclick: () => dire({ t: 'tickets_lister', projet: v.projet }) }, t('tickets_bouton')));
  blocProjet.copies = copies;
  blocProjet.tickets = tickets;
  blocProjet.bloc.replaceChildren(...[
    h('h3', {}, t('methode_projet')), h('p.aide', {}, t('methode_projet_aide')),
    depot.length ? h('p.aide', {}, t('methode_depot', { liste: depot.join(' ; ') })) : null,
    corps,
    h('label.champ-methode', {}, h('span', {}, t('methode_cmd_dev', { port: '{port}' })), dev),
    h('label.champ-methode', {}, h('span', {}, t('methode_cmd_tests')), tests),
    h('div.rangee', {}, h('button.principal', { type: 'button', onclick: () => dire({ t: 'methode_enregistrer', portee: 'projet', projet: v.projet, reglages: lireChamps(corps), commandes: { dev: dev.value, tests: tests.value } }) }, t('enregistrer'))),
    h('h3', {}, t('copies_titre')), copies,
    h('h3', {}, t('tickets_titre')), h('p.aide', {}, t('tickets_aide', { n: v.effectif.tickets })), tickets,
  ].filter(Boolean)); // replaceChildren écrirait « null » là où h() l'ignore
}

function dessinerCopies(m) {
  if (blocProjet?.nom !== m.projet || !blocProjet.copies) return;
  blocProjet.copies.replaceChildren(...(m.liste.length ? m.liste.map((c) => h('div.rangee.ligne-copie', {},
    h('span', {}, t('copie_ligne', { branche: c.branche, modifies: c.modifies ?? 0, avance: c.avance ?? '?', principale: c.principale || '?' })),
    h('button.discret', { type: 'button', onclick: () => {
      if (c.modifies && !confirm(t('copie_effacer_force'))) return;
      dire({ t: 'copie_effacer', projet: m.projet, nom: c.nom, forcer: Boolean(c.modifies) });
    } }, t('copie_effacer')))) : [h('p.aide', {}, t('copies_vide'))]));
}

function dessinerTickets(m) {
  if (blocProjet?.nom !== m.projet || !blocProjet.tickets) return;
  if (!m.liste.length) return blocProjet.tickets.replaceChildren(h('p.aide', {}, t('tickets_vide')));
  const cases = m.liste.map((x) => h('label.option', {}, h('input', { type: 'checkbox', value: String(x.numero), onchange: limiter }), h('span', {}, `#${x.numero} ${x.titre}`), x.etiquettes.length ? h('small', {}, ` ${x.etiquettes.join(', ')}`) : null));
  function limiter() {
    const cochees = cases.map((c) => c.querySelector('input')).filter((i) => i.checked);
    for (const c of cases) { const i = c.querySelector('input'); i.disabled = !i.checked && cochees.length >= m.nombre; }
  }
  blocProjet.tickets.replaceChildren(...cases, h('div.rangee', {}, h('button.principal', { type: 'button', onclick: () => {
    const numeros = cases.map((c) => c.querySelector('input')).filter((i) => i.checked).map((i) => Number(i.value));
    const choisi = document.getElementById('compte')?.value;
    dire({ t: 'tickets_traiter', projet: m.projet, numeros, compte: ['orchestre', 'salon'].includes(choisi) || !choisi ? 'defaut' : choisi });
  } }, t('tickets_lancer'))));
}

// --- Bandeau de la discussion affichée
const bandeau = () => document.getElementById('bandeau-methode');
const parSession = new Map(); // id -> { copie, env, verif, etatCopie, proposition }
const etatDe = (id) => parSession.get(id) || parSession.set(id, {}).get(id);
const adresseEnv = (ticket) => `${location.protocol}//e-${ticket}.localhost${location.port ? `:${location.port}` : ''}/`;

function afficherEnv(env) {
  const voile = h('div.voile.voile-env', {});
  const cadre = h('iframe.cadre-env', { src: adresseEnv(env.ticket), title: t('env_bouton'), sandbox: 'allow-scripts allow-same-origin allow-forms allow-popups allow-modals allow-downloads' });
  voile.append(h('div.boite.boite-env', {},
    h('header', {}, h('h2', {}, `${t('env_bouton')} · ${env.dossier?.split(/[\\/]/).slice(-1)[0] || ''}`),
      h('div.rangee', {},
        h('button', { type: 'button', onclick: () => { cadre.src = adresseEnv(env.ticket); } }, t('env_recharger')),
        h('a.bouton', { href: adresseEnv(env.ticket), target: '_blank', rel: 'noopener noreferrer' }, t('env_dehors')),
        h('button', { type: 'button', onclick: () => voile.remove() }, t('fermer')))),
    cadre));
  document.body.append(voile);
}

function afficherJournal(env) {
  const voile = h('div.voile', {});
  voile.append(h('div.boite', {}, h('header', {}, h('h2', {}, t('env_journal')), h('button', { type: 'button', onclick: () => voile.remove() }, t('fermer'))),
    h('pre.journal-env', {}, env.journal || '—')));
  document.body.append(voile);
}

function dessinerBandeau() {
  const id = session();
  const el = bandeau();
  if (!el) return;
  const e = id ? parSession.get(id) : null;
  if (!id || !e) { el.hidden = true; return; }
  const lignes = [];
  if (e.copie) {
    const c = e.copie;
    lignes.push(h('div.ligne-bandeau', {},
      h('span.etiquette-copie', {}, t('bandeau_copie', { branche: c.branche, principale: c.principale || '?', base: c.base || '?' })),
      e.etatCopie ? h('small', {}, t('bandeau_copie_etat', { modifies: e.etatCopie.modifies ?? 0, avance: e.etatCopie.avance ?? '?' })) : null,
      h('button.discret', { type: 'button', onclick: () => dire({ t: 'copie_etat', session: id }) }, t('bandeau_etat')),
      h('button.discret', { type: 'button', onclick: () => dire({ t: 'copie_ramener', session: id }) }, t('bandeau_ramener', { principale: c.principale || 'main' })),
      h('button.discret', { type: 'button', onclick: () => confirm(t('bandeau_supprimer_ok')) && dire({ t: 'copie_supprimer', session: id }) }, t('bandeau_supprimer'))));
  }
  const env = e.env && e.env.statut !== 'aucun' ? e.env : null;
  const actions = [];
  if (env?.statut === 'pret') actions.push(h('button.principal', { type: 'button', onclick: () => afficherEnv(env) }, t('env_afficher')), h('a.bouton.discret', { href: adresseEnv(env.ticket), target: '_blank', rel: 'noopener noreferrer' }, t('env_dehors')));
  if (env) actions.push(h('button.discret', { type: 'button', onclick: () => dire({ t: 'env_etat', session: id, journal: true }) || (e.voirJournal = true) }, t('env_journal')));
  if (env && env.statut !== 'arrete') actions.push(h('button.discret', { type: 'button', onclick: () => dire({ t: 'env_arreter', session: id }) }, t('env_arreter')));
  if (!env || env.statut === 'arrete') actions.push(h('button.discret', { type: 'button', onclick: () => dire({ t: 'env_proposer', session: id }) }, env ? t('env_relancer') : t('env_bouton')));
  lignes.push(h('div.ligne-bandeau', {},
    env ? h('span.etat-env.' + env.statut, {}, `${t('env_bouton')} : ${env.statut === 'arrete' ? t('env_arrete', { code: env.code != null ? ` (${env.code})` : '' }) : t('env_' + env.statut)}`) : null,
    ...actions,
    e.verifEnCours ? h('span.verif-en-cours', {}, t('verif_en_cours')) : null));
  if (e.proposition) {
    const p = e.proposition;
    const champCmd = h('input', { type: 'text', maxLength: 300, spellcheck: false, placeholder: t('env_aucune') });
    champCmd.value = p.commande || '';
    lignes.push(p.actif === false ? h('p.aide', {}, t('env_desactive')) : h('form.ligne-bandeau.proposition-env', { onsubmit: (ev) => {
      ev.preventDefault();
      if (!champCmd.value.trim()) return;
      e.proposition = null;
      dire({ t: 'env_demarrer', session: id, commande: champCmd.value.trim() });
      dessinerBandeau();
    } }, h('label', {}, h('span', {}, t('env_commande')), champCmd), h('button.principal', { type: 'submit' }, t('env_lancer')),
    h('button.discret', { type: 'button', onclick: () => { e.proposition = null; dessinerBandeau(); } }, t('annuler')),
    h('small.aide', {}, t('env_lancer_aide'))));
  }
  el.replaceChildren(...lignes);
  el.hidden = false;
}

/** `{ session: () => id de la discussion affichée }` */
export function initMethode(a) {
  session = a.session;
  document.getElementById('ouvrir-methode')?.addEventListener('click', ouvrirMethode);
  ecouter((m) => {
    if (m.t === 'methode') {
      vue = m;
      if (m.projet) dessinerBlocProjet(m);
      else if (!panneau().hidden) dessinerPanneau();
    } else if (m.t === 'methode_enregistree') notifier(t('methode_enregistree'));
    else if (m.t === 'copies') dessinerCopies(m);
    else if (m.t === 'tickets') dessinerTickets(m);
    else if (m.t === 'tickets_ouverts') {
      notifier(t('tickets_ouverts', { n: m.ouverts.length }) + (m.echecs.length ? ' ' + t('tickets_echecs', { liste: m.echecs.map((x) => `#${x.numero} (${aTexte('refus_' + x.code) ? t('refus_' + x.code) : x.code})`).join(', ') }) : ''), { echec: !m.ouverts.length });
    } else if (m.t === 'copie_supprimee') {
      if (m.session) parSession.delete(m.session);
      dessinerBandeau();
    } else if (m.t === 'rejouer') {
      const e = etatDe(m.session);
      e.copie = m.resume?.copie || null;
      dire({ t: 'env_etat', session: m.session });
      dessinerBandeau();
    } else if (m.t === 'copie_etat') {
      etatDe(m.session).etatCopie = m;
      dessinerBandeau();
    } else if (m.t === 'environnement') {
      const e = etatDe(m.session);
      e.env = m;
      if (e.voirJournal && m.journal != null) { e.voirJournal = false; afficherJournal(m); }
      dessinerBandeau();
    } else if (m.t === 'env_proposition') {
      const e = etatDe(m.session);
      e.proposition = m;
      if (m.environnement) e.env = m.environnement;
      dessinerBandeau();
    } else if (m.t === 'verification' && m.session) {
      etatDe(m.session).verifEnCours = m.statut === 'en_cours';
      dessinerBandeau();
    } else if (m.t === 'info' && m.code === 'copie_ramenee' && m.session) {
      dire({ t: 'copie_etat', session: m.session });
    }
  });
}

/** La discussion affichée change (ou plus aucune) : le bandeau suit. */
export const majBandeauMethode = () => dessinerBandeau();
