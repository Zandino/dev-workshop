// Bouton ↻ de l'en-tête : redémarrer la discussion affichée quand elle reste bloquée, sans redémarrer le serveur ni
// toucher aux autres discussions (serveur/redemarrer-session.mjs). Son fil et sa mémoire restent ; si elle travaille,
// son tour en cours est coupé : on te le demande d'abord.
import { notifier } from './dom.js';
import { t, ajouterTextes } from './i18n.js';
import { dire, ecouter } from './canal.js';

ajouterTextes({
  fr: {
    redemarrer_session: 'Redémarrer la discussion',
    redemarrer_confirmer: 'Elle est en train de travailler : son tour en cours sera coupé. Redémarrer la discussion quand même ?',
    redemarrer_en_cours: 'Redémarrage de la discussion…',
    info_discussion_redemarree: '🔄 Discussion redémarrée : l’IA a été relancée, avec tout l’historique.',
    info_discussion_redemarree_coupe: '🔄 Discussion redémarrée : le tour en cours a été coupé, l’IA a été relancée avec tout l’historique. Renvoie ta demande si besoin.',
    refus_redemarrage_en_cours: 'Cette discussion est déjà en train de redémarrer.',
  },
  en: {
    redemarrer_session: 'Restart the conversation',
    redemarrer_confirmer: 'It is working: its current turn will be cut. Restart the conversation anyway?',
    redemarrer_en_cours: 'Restarting the conversation…',
    info_discussion_redemarree: '🔄 Conversation restarted: the AI was relaunched, with the whole history.',
    info_discussion_redemarree_coupe: '🔄 Conversation restarted: the current turn was cut, the AI was relaunched with the whole history. Send your request again if needed.',
    refus_redemarrage_en_cours: 'This conversation is already restarting.',
  },
});

/** `lire.session()` : la discussion affichée ; `lire.etat()` : son état (occupe, ferme). */
export function initRedemarrer(lire) {
  const bouton = document.getElementById('redemarrer-session');
  bouton.addEventListener('click', () => {
    const session = lire.session();
    if (!session || bouton.disabled) return;
    if (lire.etat().occupe && !window.confirm(t('redemarrer_confirmer'))) return;
    bouton.disabled = true; // un clic à la fois : la réponse (fil rejoué ou refus) le libère
    notifier(t('redemarrer_en_cours'), { duree: 3000 });
    dire({ t: 'redemarrer_session', session });
  });
  ecouter((m) => {
    if (m.t === 'rejouer' || (m.t === 'refus' && m.ordre === 'redemarrer_session')) bouton.disabled = false;
  });
}

/** Le bouton suit l'en-tête : visible pour une discussion ouverte. */
export function majRedemarrer(ecran) {
  document.getElementById('redemarrer-session').hidden = !ecran.session || Boolean(ecran.etat.ferme);
}
