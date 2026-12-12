# Dev Workshop — L'atelier des dev

Interface graphique, dans le navigateur, pour développer avec des IA depuis un serveur : conversation en direct,
cartes d'outils et diffs, demandes d'accord, jauge de contexte et consommation de jetons, reprise des sessions,
commandes « / » cherchables. Plusieurs comptes (Claude, API compatibles OpenAI) et discussions entre IA.
Interface en français ou en anglais.

Tout tourne sur le serveur : les comptes y sont connectés une fois, l'écran ne fait qu'afficher.

Logiciel libre, développé par l'équipe Deltinfo Studio et publié sous licence Apache 2.0. État : version 0.7, jeune ; lire « Limites
connues » avant de s'en servir.

> **In English.** Dev Workshop is a self-hosted web interface for coding with AI agents (Claude Code, OpenAI Codex,
> Gemini CLI, plus any OpenAI-compatible server such as LM Studio or Ollama) from a server. Accounts sign in once on
> the server; every command and file change comes back to the screen for approval; several agents can discuss the
> same question. The interface is available in French and English. The documentation below is in French.

## Lancer

```bash
git clone <adresse du dépôt> dev-workshop
cd dev-workshop
npm install
npm start
```

Le serveur écoute sur `127.0.0.1:5330` **uniquement**. Lancé dans un terminal, il affiche le lien d'accès complet
(avec le jeton). Depuis le poste :

- VS Code Remote-SSH : onglet « Ports », rediriger le port 5330, puis ouvrir le lien affiché ;
- ou `ssh -L 5330:127.0.0.1:5330 <serveur>`, puis ouvrir le lien affiché.

Il faut Node.js 20 ou plus récent, et Claude Code connecté sur le serveur pour le compte par défaut.

### Logiciel de bureau (Windows ; macOS et Linux à venir)

Le dossier `bureau/` contient un logiciel (Electron) qui évite le terminal : on enregistre son serveur une fois
(alias SSH ou `utilisateur@adresse`, dossier de Dev Workshop sur le serveur), puis « Se connecter » :

1. le logiciel se connecte par SSH avec le client du système (`ssh`), donc avec les clés, l'agent, la configuration et
   les hôtes connus de la personne : il ne lit jamais une clé privée ni un mot de passe, et ne saute jamais la
   vérification de l'hôte (un serveur inconnu se valide une fois dans un terminal) ;
2. si Dev Workshop ne répond pas sur le serveur, il le démarre, détaché (il continue de tourner quand le logiciel se
   ferme ; journal dans `~/.config/dev-workshop/serveur.log`) ;
3. il lit le jeton d'accès sur le serveur, par cette même liaison SSH, et le garde en mémoire : il n'est ni affiché, ni
   écrit sur le disque du poste (la fenêtre de l'atelier n'a qu'un stockage en mémoire, vidé à la fermeture). C'est
   une exception assumée à « le lien n'apparaît que dans un terminal » : il ne sort que vers la personne qui a déjà
   la main sur le serveur par SSH ;
4. il ouvre un tunnel SSH vers `127.0.0.1:5330` et affiche l'atelier dans sa propre fenêtre.

**Premier branchement.** Le bouton « Guide de démarrage » accompagne pas à pas : il trouve la clé SSH du poste ou en
crée une (ed25519, sans phrase secrète, dans `~/.ssh`), ouvre un terminal qui la dépose sur le serveur (c'est là, et
seulement là, que la personne tape le mot de passe du serveur et valide son empreinte ; sous macOS et Linux, une
commande `ssh-copy-id` est proposée), puis teste la connexion.

**Installation sur le serveur.** Si Dev Workshop n'est pas dans le dossier indiqué, « Installer sur ce serveur »
l'installe dans le compte de la personne, sans droits d'administrateur (`bureau/src/installer.sh`) : Node.js 22
depuis nodejs.org s'il manque (version figée, empreinte SHA-256 vérifiée), le code de la version du logiciel depuis
GitHub, puis `npm ci`. En option, une ligne `@reboot` ajoutée au crontab relance Dev Workshop quand le serveur
redémarre. Rien n'est écrasé : un dossier non vide qui n'est pas Dev Workshop est refusé. Linux seulement.

La page du serveur n'a aucun accès au poste (pas de Node, pas de pont) ; ses liens s'ouvrent dans le navigateur.
Les serveurs enregistrés sont rangés dans le dossier d'application de la personne, jamais dans le projet.

```bash
cd bureau
npm install
npx install-electron   # télécharge Electron (cette version ne le fait plus à l'installation)
npm start              # lancer depuis les sources
npm run dist           # fabriquer l'installeur Windows (bureau/dist/)
```

**Télécharger.** Les installeurs (Windows, macOS, Linux en AppImage) sont fabriqués par GitHub Actions à partir de ce
dépôt, à chaque version, et déposés dans les « Releases » du projet (`.github/workflows/bureau.yml`).

**Pas encore signés.** Windows affiche un avertissement SmartScreen au premier lancement (« Informations
complémentaires », puis « Exécuter quand même ») ; si le « Contrôle intelligent des applications » de Windows 11 est
actif, il bloque le logiciel sans proposer de passer outre. Sous macOS, le premier lancement demande une autorisation
dans Réglages système › Confidentialité et sécurité. Une signature gratuite pour logiciels libres est demandée.

**Mises à jour.** Sous Windows et en AppImage, le logiciel vérifie les nouvelles versions au démarrage puis toutes les
six heures, les télécharge, contrôle leur empreinte (sha512) et propose de redémarrer ; rien ne s'installe sans
accord. Cette vérification contacte `github.com` ; elle se coupe en bas de la fenêtre d'accueil (voir `PRIVACY.md`). Sous macOS (non signé), il indique seulement la page des versions (menu Aide › Rechercher des mises à jour).

Variables : `DEVWORKSHOP_PORT` (5330 par défaut), `DEVWORKSHOP_ROOT` (racine des projets, `~/dev` par défaut).

## Comptes

Bouton « Comptes » de l'en-tête. Réglages dans `~/.config/dev-workshop/` (`DEVWORKSHOP_CONFIG` pour un autre dossier).

**Connexion par compte**, sans clé d'API : on ajoute un compte, on clique « Se connecter », la page de connexion du
fournisseur s'ouvre dans le navigateur, et l'outil officiel range la connexion dans le dossier du compte
(`comptes/<id>`). Autant de comptes qu'on veut par fournisseur.

| Compte | Outil piloté | Connexion | État |
| --- | --- | --- | --- |
| Claude (compte du serveur) | Claude Code, `~/.claude` | déjà faite, non modifiable d'ici | essayé |
| Claude (autres comptes) | Claude Code, `CLAUDE_CONFIG_DIR` | lien, puis code à coller | lien essayé, connexion complète non |
| ChatGPT | `codex app-server`, `CODEX_HOME` | lien + code à saisir sur la page | lien essayé, aucun tour réel |
| Gemini | `gemini --acp`, `GEMINI_CLI_HOME` | lien, puis code à coller | lien essayé, aucun tour réel |
| Junie (JetBrains) | `junie --acp=true`, `JUNIE_HOME` | jeton Junie (junie.jetbrains.com/cli) | protocole essayé, aucun tour réel |

Ces trois outils **agissent** (fichiers, commandes). Par défaut (mode manuel), chaque action revient à l'écran pour
accord. Le mode se choisit session par session : manuel, automatique (Claude : un classifieur valide et ne demande
qu'en cas de doute), accepter les modifications, plan, et « tout autoriser » (aucune demande : Claude
`bypassPermissions`, Codex `approvalPolicy: never`, Gemini `yolo`). Ce dernier se confirme à l'écran et reste signalé
en rouge tant qu'il est actif ; avec Codex, les écritures restent bornées au dossier du projet. Les règles de
`~/.claude/CLAUDE.md` sont transmises à tous : consigne ajoutée pour les autres comptes Claude et pour Codex, fichier
`GEMINI.md` du compte pour Gemini. Les autres comptes démarrent sans les compétences, plugins et connecteurs du compte
du serveur.

Le lien et les codes de connexion ne sont envoyés qu'à l'écran qui les demande : ni journal, ni rejeu. Les fichiers
d'identifiants des outils ne sont jamais lus par l'devworkshop.

**IA par adresse** (serveur compatible OpenAI) : LM Studio, Ollama, ou une API avec clé. Adresse, modèle et clé
éventuelle. Le `http` n'est accepté que sur le serveur ou le réseau privé (LM Studio sur un poste du réseau, par
exemple) ; ailleurs il faut `https`. La clé est rangée dans `cles/<id>` et ne ressort plus : l'écran n'en connaît
que la longueur. Ces IA **discutent mais n'agissent pas**. Jetons affichés tels que renvoyés ; ni coût ni taille de
fenêtre, faute de source.

Retirer un compte efface sa clé d'API ; le dossier de connexion d'un compte est laissé en place.

## Discussion à plusieurs

Bouton « Discussion à plusieurs » : deux à quatre participants (compte, modèle, nom), qui peuvent être plusieurs
fois le même compte. Sur chaque demande, les IA parlent à tour de rôle, jamais en même temps, puis s'arrêtent :

- le nombre de tours de parole par IA et par demande est borné (2 par défaut, 6 au plus) ; une IA qui n'a rien à
  ajouter passe son tour, et la discussion s'arrête quand plus personne n'a rien à dire ;
- seul le **texte final** d'une réponse est transmis aux autres : jamais les résultats d'outils ni le contenu des
  fichiers. Un participant « externe » (API hors du serveur) reçoit donc ce que disent les autres IA ; l'écran le
  signale avant de démarrer ;
- chaque message relayé est signé ; la consigne dit à chaque IA qu'un autre participant n'est pas l'utilisateur ;
- le mode reste « demander avant d'agir » (ou « plan ») : chaque demande d'accord revient à l'écran, signée ;
- « Arrêter » coupe la discussion ; une IA qui ne répond pas est mise à l'écart, les autres continuent.

**Limite d'utilisation atteinte** (abonnement, quota) : partout, une autre IA prend le relais avec l'historique.
Une seule IA : la suivante des IA connectées reprend la dernière demande (d'abord les autres comptes Claude). À
plusieurs : l'IA arrivée à sa limite n'est plus relancée avant sa remise à zéro (l'heure donnée par Claude, sinon
30 min ; le fil dit « de retour vers 15:20 ») ; en concertation, les autres se répartissent le travail sans elle ; en
exécution, une autre (du même genre d'abord) reprend sa part ; si toutes sont à leur limite, une IA connectée hors de
la discussion vient en renfort jusqu'à leur retour. Orchestre : un sous-agent à sa limite rend la main à la cheffe,
qui confie la tâche à une autre IA ; la cheffe à sa limite est remplacée par un autre compte Claude. Sans aucune IA
pour reprendre, le tour s'arrête et une alerte le dit.

L'équipe d'une discussion déjà ouverte se change sans en ouvrir une autre : 👥 part de l'équipe en place et
« Appliquer à cette discussion » y met d'autres IA (ajouter, retirer, changer) ; la liste des IA, en haut, revient à
une seule IA ou passe à l'orchestre. La nouvelle équipe reçoit l'historique en consigne (réponses signées), l'ancienne
est fermée ; refusé pendant qu'une IA travaille. Les IA de la nouvelle équipe démarrent une nouvelle session de leur
côté (Claude Code compris) : elles connaissent la conversation par cet historique, borné à ses 20 000 derniers
caractères.

## Entre discussions

Chaque IA qui a des outils (Claude, Codex, Gemini, Copilot) reçoit quatre outils propres à Dev Workshop :

- `discussions` : les autres discussions ouvertes, tous projets confondus (id, projet, titre, IA, état) ;
- `lire_discussion` : leurs derniers échanges (le texte des demandes et des réponses, pas les résultats d'outils) ;
- `envoyer_message` : un message à une autre discussion. Libre, elle le traite d'elle-même ; occupée, dès qu'elle est
  libre. Sa réponse finale revient ensuite à l'envoyeuse, comme un nouveau message qui la
  relance. Rien n'attend : deux discussions qui s'écrivent en même temps ne se bloquent pas ;
- `poser_question` (IA autres que Claude, qui a la sienne) : la fenêtre de questions à onglets, la même que celle de
  Claude ; la réponse arrive à l'IA comme prochain message.

À l'écran, un message venu d'une autre discussion est à gauche, signé de son origine (« ↪ De « titre » · projet ·
IA ») ; l'IA qui le reçoit sait qu'il vient d'une IA collègue, pas de toi. Garde-fou : au plus 6 messages entre
discussions par demande de ta part ; au-delà, l'échange s'arrête, le message ne part pas et une alerte te prévient.
Entre elles, les IA exécutent sans te demander : une discussion traite tout de suite un message venu d'ailleurs, et les
demandes d'accord d'outil de ce tour-là passent d'elles-mêmes, quel que soit son mode. Ses questions te parviennent
toujours, comme le plan d'une discussion en mode plan, et les refus des règles d'accord du projet valent toujours.
Attention : une discussion en mode manuel qui écrit à une autre exécute aussi sans te demander pendant le tour où la
réponse lui revient. Le texte
d'un message est cité dans les historiques : il ne peut pas s'y faire passer pour toi. Une discussion fermée prévient
celles qui attendaient sa réponse. Les messages en attente ne survivent pas à un redémarrage du serveur.

Claude reçoit ces outils dans le serveur même ; les autres IA par l'adresse locale `/mcp` (127.0.0.1 seulement), avec
un jeton propre à chaque IA lancée, oublié quand elle s'arrête (pour Codex, il passe par l'environnement de son
processus, sous un nom que Codex retire des commandes qu'il lance, jamais par `config.toml`). Ces outils-là passent
toujours sans demande d'accord (les autres seulement entre IA, voir plus haut) ; le nom de leur serveur est tiré au hasard à chaque démarrage, pour qu'un dépôt ne
puisse pas s'en faire passer. Qwen Code ne sait pas joindre cette adresse : il s'en passe.

## Méthode de travail

Plusieurs IA qui travaillent en même temps sur un projet, et qui vérifient elles-mêmes leur travail avant de te le
rendre. Bouton « Méthode de travail » en bas de la barre (réglages du serveur), et bloc « Méthode de ce projet » dans
les réglages d'un projet. Les défauts marchent sans rien régler :

| Réglage | Défaut | Ce que ça fait |
| --- | --- | --- |
| Copie Git par discussion | dès qu'une autre discussion y travaille | la discussion travaille dans `<racine>/.dw-copies/<projet>/dw-<nom>-<id>`, sur sa branche `dw/<nom>-<id>`, partie du dernier commit ; `node_modules` relié, fichiers `.env` copiés. Hors du dossier du projet : ses outils ne voient pas les copies (Vitest lancé dans le projet y trouvait sinon les essais de chaque copie) |
| Environnement d'essai | sur demande | le serveur de développement du projet, lancé dans le dossier de la discussion, sur un port libre, vu à l'adresse `http://e-<ticket>.localhost:<port>/` |
| Vérification en fin de tour | légère (la page seulement) | après un tour qui a changé des fichiers : la page d'essai chargée dans Chromium sans écran (erreurs JavaScript, console, requêtes en échec, capture) ; au niveau « complet », aussi la commande d'essais réglée pour le projet |
| Corrections automatiques | 2 par demande | les problèmes trouvés sont renvoyés à l'IA, au plus ce nombre de fois par message de la personne |
| Preuves | captures | captures (et vidéo au choix) gardées dans `.devworkshop/preuves/` du dossier de la discussion, hors du suivi Git |
| Compétences du projet | l'IA propose, tu valides | un problème corrigé qui risque de revenir devient `.claude/skills/<nom>/SKILL.md` dans le dépôt ; les compétences du projet sont données à toutes les IA |
| Suivi des PR | prévenir | la PR de la branche d'une copie est regardée toutes les 5 min (`gh`) : nouveaux commentaires, commentaires de ligne, essais de CI en échec ; « l'IA traite les retours » les lui envoie (3 fois au plus par PR) |
| Choix des modèles (orchestre) | économe | consigne de la cheffe d'orchestre |
| Environnements en même temps | 2 | arrêt après 30 min sans visite |
| Tickets d'un coup | 3 | « Traiter des tickets… » (réglages du projet) : une discussion par ticket GitHub choisi, chacune dans sa propre copie, le ticket en premier message |

La discussion affichée montre un bandeau : sa copie (branche, état, « Ramener dans main », « Supprimer la copie ») et
son environnement d'essai (« Afficher » dans Dev Workshop, « Ouvrir dans le navigateur », journal, arrêt). Ramener =
fusion `--no-ff` de la branche dans la branche de départ, refusée si la copie a du travail non enregistré, si le
dossier du projet n'est pas propre ou a changé de branche ; en cas de conflit, rien ne change.

**Trois niveaux** : les défauts ; les réglages du serveur (`methode.json` du dossier des réglages, seul ce qui
s'écarte des défauts est gardé) ; pour un projet, le fichier `.devworkshop/methode.json` de son dépôt (partagé avec
l'équipe), puis tes réglages pour ce projet, qui ont le dernier mot. **Le fichier du dépôt ne peut que rendre plus
prudent** (moins de vérification, moins de corrections, compétences proposées plutôt qu'écrites seules…), et les
commandes n'en sont jamais lues : un dépôt cloné, ou une IA qui l'écrit, ne fait rien lancer au serveur.

**Prudences** (deux saturations de mémoire du serveur pendant la mise au point) :

- une commande (serveur de dev, essais) ne se lance que si tu l'as vue et acceptée : la commande devinée d'après
  `package.json` s'affiche, « Lancer » l'accepte et la retient pour le projet ; seule celle-là peut repartir seule
  (environnement « aussi pour la vérification ») ;
- une seule vérification à la fois sur tout le serveur, avec un contrôle de mémoire, des délais, et jamais d'essais
  devinés (`npm test`, `tsc`…) : seulement la commande d'essais que tu as réglée ;
- rien n'est envoyé à l'IA pendant qu'un accord t'attend, ni si tu as écrit pendant la vérification ; le compteur de
  corrections repart seulement à ton message, pas aux messages de Dev Workshop ;
- la vérification ne concerne pour l'instant que les discussions à une seule IA (pas le salon ni l'orchestre).

L'adresse `e-<ticket>.localhost` est une origine à part (le code du projet ne peut pas lire le jeton de l'écran) ; le
navigateur envoie tout `*.localhost` vers la machine, puis le tunnel du logiciel de bureau ; le ticket, aléatoire, en
est la seule clé. Le rechargement à chaud (WebSocket) est relayé ; l'hôte et l'origine sont réécrits pour le serveur
de développement (Vite refuse sinon un nom d'hôte inconnu).

Éprouvé : modules seuls (`tests/methode.mjs`, Chromium compris sur le serveur), un vrai projet Vite et son
rechargement à chaud à travers le relais, l'écran entier sur fausses IA dans Chromium (`tests/ecran-methode.cjs`).
Pas encore éprouvé : un vrai tour d'IA corrigé par la vérification, une vraie PR suivie, de vrais tickets GitHub.
Le cache de Vite (`node_modules/.vite`) est partagé par les copies, comme tout `node_modules` : sans souci avec les mêmes
dépendances (vérifié avec deux copies à la fois) ; un projet dont les copies changent de dépendances peut le voir se
reconstruire. Next (Turbopack) avec un `node_modules` relié hors de sa racine n'a pas été essayé.

## Sécurité

Cette page donne la main sur le serveur (commandes, fichiers). Les garde-fous sont côté serveur :

- écoute locale seulement, pas d'exposition réseau. L'atelier n'a ni comptes d'utilisateurs ni chiffrement : il
  est fait pour une personne, derrière une redirection de port. Ne pas l'exposer tel quel sur un réseau ;
- jeton d'accès aléatoire (`~/.config/dev-workshop/jeton`, lisible par le seul propriétaire), exigé à l'ouverture
  du canal ; il n'est jamais écrit dans un journal ;
- contrôle des en-têtes `Host` et `Origin` : une autre page ouverte dans le navigateur ne peut pas piloter le port ;
- projets bornés à la racine (`~/dev`), liens symboliques compris ;
- les clés d'API ne sont jamais renvoyées à l'écran ni écrites dans un journal ;
- le contournement complet des permissions n'est pas proposé ; les modes offerts sont « demander avant d'agir »,
  « accepter les modifications » et « plan » ;
- les règles de `~/.claude/CLAUDE.md` et des `CLAUDE.md` de projet s'appliquent aux sessions ouvertes ici
  (`settingSources` : utilisateur, projet, local) ;
- tout texte venu du modèle ou d'un outil est affiché en texte brut ou en Markdown assaini (DOMPurify), sous une
  politique de contenu stricte (aucun script ni style en ligne) ;
- les terminaux du serveur (voir « Terminaux ») sont un shell pour qui a le jeton, hors des règles d'accord du
  projet. Ils ne se pilotent que depuis le canal de l'écran, jamais par les outils des IA.

## Jetons et coût

Tous les chiffres viennent de Claude Code, sans table de prix dans ce dépôt : occupation du contexte, jetons
d'entrée, de sortie, de cache lu et écrit par modèle, coût estimé au tarif public depuis l'ouverture de la session,
limite de l'abonnement quand elle est signalée. Avec un abonnement, le coût affiché n'est pas une facture.

## Organisation

```
serveur/index.mjs                 serveur HTTP (fichiers) + WebSocket
serveur/securite.mjs              jeton, origine, dossiers bornés, en-têtes
serveur/canal.mjs                 ordres reçus de l'écran
serveur/sessions.mjs              sessions vivantes, journal rejoué à la reconnexion
serveur/comptes.mjs               comptes et clés d'API
serveur/connexion.mjs             connexion par compte (lien relayé à l'écran)
serveur/salon.mjs                 discussion à plusieurs (tours de parole, relais)
serveur/fournisseurs/             claude.mjs, codex.mjs, gemini.mjs (agents), api.mjs (serveur compatible OpenAI)
public/                           la page, sans étape de construction
public/js/i18n.js                 textes français et anglais
public/js/commandes.js            descriptions traduites des commandes « / »
tests/parcours.mjs                parcours du canal (sécurité, permission, compteurs)
tests/ecran.mjs                   la vraie page dans un navigateur simulé, sur le vrai serveur
```

Une discussion continue de tourner si l'onglet se ferme ; elle apparaît en tête de la liste « Discussions » de son
projet (ou dans « Ouvertes dans d'autres projets ») et se rejoue à la reconnexion. Elle s'arrête avec le serveur et
reste reprenable depuis la liste de son projet.

Dans la barre, les projets et les discussions d'un projet se rangent dans l'ordre voulu : glisser une ligne avant ou
après une autre, ou ▲ ▼ au survol (Alt+↑ / Alt+↓ au clavier). L'ordre est gardé sur le serveur (`ordre.json` des
réglages), pour tous les écrans. Un projet replié montre l'état le plus pressant de ses discussions ouvertes : ✋ un
accord ou une question t'attend, puis un échec pas encore lu, puis une IA au travail, puis une fin pas encore lue.

## Discussions et fiche du projet

- Chaque projet liste ses discussions, les plus récentes en haut. « Toutes les discussions » les montre tous projets
  confondus, avec une recherche dans les titres.
- « Ranger » déplace une discussion dans un autre projet, créé au passage si besoin : elle y reprend avec la fiche de
  ce projet. Le SDK de Claude Code ne sait pas déplacer une session : Dev Workshop recopie lui-même son fichier dans
  le dossier de Claude du nouveau projet (dossier de travail réécrit, date et sous-agents conservés), puis ne retire
  l'original, par le SDK, qu'une fois la copie reconnue. C'est le seul endroit où il écrit dans les fichiers de Claude
  Code. Refusé si elle est interrompue ou à la corbeille.
- Une discussion **ouverte** se range aussi (⇄ ou glisser sur le projet), sauf pendant qu'elle travaille, attend ton
  accord ou traite un message d'une autre discussion. Le Claude du serveur s'arrête, sa session est déplacée, et il
  la reprend dans le nouveau dossier avec tout son contexte (si le déplacement échoue, il la reprend là où elle
  était). Les autres (plusieurs IA, autre compte, équipe changée en route) repartent dans le nouveau dossier avec
  l'historique en consigne. Le fil dit où elle a été rangée.
- Une discussion se renomme depuis la barre (✎ au survol, ou F2) ; celle du Claude du serveur l'est aussi chez
  Claude Code.
- La fiche du projet (réglages ⚙) est donnée à toutes les IA au début de chaque discussion du projet. Dans une
  discussion, « Retenir pour le projet » demande à l'IA ce qu'il faut garder ; tu relis et corriges, et rien n'est
  ajouté à la fiche sans ton clic.
- Chaque discussion a aussi sa **mémoire** (🧠 dans l'en-tête), en deux parties. *Tes instructions* : l'IA les suit ;
  elle peut seulement proposer de les changer, par une demande d'accord à l'écran (raison, avant, après). *Ce que
  l'IA retient* : elle le tient à jour elle-même avec ses outils (décisions, faits utiles, préférences, reste à faire ;
  12 000 caractères au plus, réécrit quand il faut raccourcir), le fil dit qui a noté quoi, et tu peux le corriger.
  Toutes les IA de la discussion la reçoivent en démarrant ; une modification faite par toi leur est transmise avec
  ton message suivant (le fil ne montre que ton message). Elle suit la discussion : redémarrage du serveur, changement
  d'équipe, rangement dans un autre projet, réouverture depuis la liste du projet. Rangée sur le serveur, dans
  `memoires/` des réglages.
- Toutes les discussions ouvertes se suivent en direct dans la barre, même quand tu en regardes une autre : ✋ elle a
  besoin de toi (un accord à donner), pastille qui pulse elle travaille, titre en gras elle a fini sans que tu l'aies
  vue (rouge : en échec), verte elle attend ton message. Un projet replié montre la ✋ de ses discussions. Fenêtre au
  premier plan, une bulle cliquable ouvre la discussion qui t'appelle ; en arrière-plan, c'est une notification du
  système. Le logiciel de bureau pose une main levée sur son icône de la barre des tâches (l'icône clignote à chaque
  nouvelle demande). La page n'ayant aucun accès au poste, elle l'annonce dans son titre (« ✋ 2 · Dev Workshop »),
  que le logiciel lit.

## Équipe en direct

Bouton « Équipe en direct » de l'en-tête : la discussion comme un appel d'équipe, à droite de la conversation (sa
largeur se règle en glissant son bord gauche ; double-clic pour la largeur d'origine). Elle partage cette colonne avec
l'aperçu : ouvrir l'un ferme l'autre. ⤢ l'agrandit par-dessus la conversation (Échap la remet à droite) ; ⧉ la
détache dans sa propre fenêtre, à poser sur un autre écran : elle suit la discussion affichée dans la fenêtre
principale, se ferme avec elle, et ⇱ l'y remet. Dans le logiciel de bureau, la fenêtre détachée demande sa version
0.7 (les versions plus anciennes refusent toute nouvelle fenêtre : un message le dit, ⤢ reste possible).

- **Chacun son personnage** : chaque IA, et chaque sous-agent (ceux que Claude lance lui-même avec son outil Task ou
  Agent, et ceux de l'orchestre), a son personnage à son bureau, dessiné par Dev Workshop, avec :
  - un **prénom**, le même tout au long de la discussion ;
  - un **style** : couleur, coiffure, teint, accessoire ;
  - une **fonction** : le rôle donné par l'orchestre, sinon le type du sous-agent (Exploratrice, Architecte…), sinon
    ce qu'il fait le plus (Développeur, Testeuse, Analyste…).
  Un clic sur le prénom ou la fonction les change, pour cette discussion.
- **Son état** : réfléchit, écrit, travaille (« Lance npm test »), attend (qui), a besoin de toi ✋, sans nouvelles
  depuis 3 min, a fini, en échec ; des badges pour une commande de plus d'une minute, les échecs, et une même action
  répétée trois fois (« tourne en rond ? »). Un sous-agent arrive avec sa mission, en retrait sous celui qui l'a
  lancé, et repart 2 min après son compte rendu. Lancé en arrière-plan, il reste au travail après la fin du tour de
  son chef (dernier outil, résumé d'étape, jetons, suivis par le SDK de Claude), et sa fin s'affiche dans le fil.
- **Au premier plan** : celui qui a besoin de toi, sinon celui qui vient d'agir (un clic sur une tuile la garde au
  premier plan), avec sa bulle et son écran partagé : le fichier qu'il modifie (lignes changées), son terminal
  (commande puis sortie), la dernière capture de son navigateur (connecteur « navigateur »).
- **Leurs voix** : chacun parle avec sa voix, accordée à son genre et à son débit, un seul à la fois ; des ondes sur
  sa tuile montrent qui parle. Voix naturelles (Piper, libre, sur ce serveur : rien ne part ailleurs), à installer une
  fois depuis l'en-tête de l'équipe : environ 360 Mo dans le dossier des réglages (environnement Python, Piper sous
  GPL-3 téléchargé depuis PyPI, trois voix françaises ou quatre anglaises depuis Hugging Face), 0,6 s pour une phrase,
  ~240 Mo le temps de la dire (rien n'est dit quand la mémoire est juste). Sans elles, les voix du système, réparties
  de la même façon.
- **Réglage « Voix »** (en-tête de l'équipe, ou bas de la barre des projets) : *Tout dire* (l'équipe affichée lit ce
  que disent les IA, et les autres discussions sont annoncées), *L'essentiel* (seulement les annonces, pour toutes
  les discussions ouvertes, même équipe fermée : « Léa a besoin de toi sur boutique », « Travail terminé sur
  boutique », « Le travail s'est arrêté sur boutique »), ou *Muet* ; et un curseur de volume.

**Skins** (personnages en images) : un dossier par personnage dans le dossier des réglages du serveur,
`skins/<nom>/`, avec une image par état : `idle`, `working`, `thinking`, `waiting`, `needs-you`, `blocked`,
`done`, `error` (JPEG, PNG, WebP ou GIF ; une vidéo en boucle `.mp4` ou `.webm` l'emporte sur l'image du même état), et
`skin.json` facultatif (`{ "prenom": "Léa", "feminin": true }`). Seule `idle` est obligatoire : un état sans image
reprend celle-ci. Un skin va au premier membre venu, qui prend son prénom ; les autres gardent les personnages dessinés.
Les images restent sur le serveur (jamais dans le dépôt) et ne bougent pas : de petits effets s'animent par-dessus selon
l'état (points de frappe, bulle de pensée, main levée, z de sommeil, confettis, alerte). Ce sont tes créations, faites par
exemple avec un générateur d'images : décris le même personnage dans les huit états, même cadrage 16:10, sans texte.

Tout vient des événements de la discussion : aucun appel de plus à une IA. Les captures (PNG, JPEG, GIF, WebP, 3 Mo au
plus) ne vont qu'aux écrans qui regardent : elles ne sont pas gardées dans l'historique, qu'elles alourdiraient.

## Dictée

- 🎤 à côté de « Envoyer » : un clic écoute, un second clic arrête, Échap annule. Le texte s'ajoute dans la zone de
  saisie, là où est le curseur ; tu le relis, rien ne part sans ton clic. 3 minutes au plus par dictée.
- Moteur, en bas de la barre latérale : **Whisper sur le serveur** (open source, gratuit, la voix ne quitte pas le
  serveur), « rapide » (whisper-small) ou « précis » (whisper-large-v3-turbo), ou **un compte API** déjà déclaré
  (OpenAI, Groq, Mistral… par leur route `/audio/transcriptions` ; la voix part chez eux).
- Whisper ne fait pas partie de l'installation de base : au premier 🎤, Dev Workshop propose de l'installer dans le
  dossier des réglages (Transformers.js et ONNX Runtime, ~750 Mo, sans sudo), puis télécharge le modèle à son premier
  usage (~250 Mo pour « rapide », ~1,1 Go pour « précis »). Relevé sur 4 cœurs de Ryzen 7700X, pour 10 s de voix :
  « rapide » 2,3 s et ~1,2 Go de mémoire, « précis » 4,5 s et ~2,8 Go. Le modèle est libéré après 10 minutes sans
  dictée.
- Il faut une adresse sûre (le logiciel de bureau, ou `localhost` par le tunnel) ; dans un navigateur, il demande
  l'accès au micro.

## Fichiers cités par les IA

- Un chemin de fichier écrit par une IA dans la conversation (`~/maquettes/page.html`, `/home/…/rapport.pdf`,
  `.devworkshop/fichiers/…`, `src/app.js`) devient un lien. Un clic l'ouvre dans l'aperçu : page web avec ses images
  et ses styles (isolée), image, PDF, Markdown, code, ou la liste d'un dossier, dont chaque fichier s'ouvre à son tour.
  On peut aussi taper un chemin en « ~/… » dans la barre de l'aperçu.
- « ⤓ » télécharge le fichier affiché sur l'appareil.
- Les IA avec outils (Claude, Codex, Gemini, Copilot) ont l'outil `montrer_fichier` : quand tu leur demandes
  d'ouvrir ou de montrer un fichier, ou pour te montrer ce qu'elles viennent de produire, il s'ouvre dans l'aperçu de
  l'écran qui affiche leur discussion (pas ailleurs). Mêmes bornes que les liens ; si personne ne regarde la
  discussion, l'IA le sait et donne le chemin.
- Bornes, vérifiées par le serveur (`serveur/ouvrir-fichier.mjs`) : le dossier personnel du serveur et la racine des
  projets, liens symboliques résolus, et jamais rien de caché (`.ssh`, `.config`, `.env`…) sauf `.devworkshop`. Un
  lien vers un fichier interdit ou absent répond par un message, sans rien montrer.

## Terminaux

- Bouton terminal dans la barre de saisie, ou Ctrl+ù (Ctrl+` sur un clavier anglais) : un panneau sous la saisie,
  comme dans un éditeur de code. Sa hauteur se règle en tirant son bord du haut ; « ⌄ » le masque sans fermer les
  terminaux.
- « + » ouvre un vrai shell du serveur dans le dossier du projet affiché (« Terminal 1 », « Terminal 2 »…, 8 au plus
  pour tout le serveur) ; × le ferme, `exit` aussi.
- Les terminaux vivent sur le serveur : recharger la page ou perdre la connexion les retrouve, avec ce qu'ils ont
  affiché (256 Ko par terminal) ; un redémarrage de Dev Workshop les ferme. Leurs commandes comptent dans la mémoire
  du serveur comme celles des IA : la veille de `serveur/memoire.mjs` peut les arrêter quand elle manque.
- L'onglet « IA » montre, en lecture seule, les commandes que lancent les IA de la discussion affichée, puis leur
  sortie. La sortie arrive quand la commande se termine (Claude ne la transmet pas en cours de route), coupée
  au-delà de 20 000 caractères comme dans le fil.
- Le pseudo-terminal vient de `@lydell/node-pty`, précompilé (rien à compiler) ; absent, le bouton « + » le dit et le
  reste marche. xterm.js (le terminal de VS Code) est servi par le serveur lui-même, sans réseau extérieur ; ses
  styles passent par des feuilles construites, sans assouplir la politique de contenu.

## Essais

Tous les essais qui se passent d'IA et de compte (environ 330 vérifications : fausses IA de `tests/faux`, navigateur
simulé, serveur lancé dans des dossiers jetables) se lancent d'un coup, en un peu plus d'une minute ; GitHub les
lance aussi à chaque demande de fusion (`.github/workflows/essais.yml`) :

```bash
bash tests/tout.sh
```

Les essais suivants demandent un serveur qui tourne. Chacun fait un tour réel sur le petit modèle :

```bash
DEVWORKSHOP_PORT=5330 node tests/parcours.mjs <projet>
DEVWORKSHOP_PORT=5330 node tests/ecran.mjs <projet> fr     # ou en
DEVWORKSHOP_PORT=5330 node tests/avance.mjs <projet>       # question de Claude, arrêt, cumul, reprise
DEVWORKSHOP_PORT=5330 node tests/salon.mjs <projet>        # comptes, API (faux serveur local), salon
DEVWORKSHOP_PORT=5330 node tests/connexion.mjs <projet>    # connexion par compte jusqu'au lien, sans appel au modèle
```

Les discussions (liste, « Ranger », « Retenir ») s'essaient sans modèle, mais en écrivant dans le dossier de Claude
Code : sur un serveur lancé avec un `HOME` jetable sous `/tmp` (l'essai refuse sinon), avec les mêmes `HOME`,
`DEVWORKSHOP_CONFIG`, `DEVWORKSHOP_ROOT` et `DEVWORKSHOP_PORT` des deux côtés :

```bash
node tests/discussions.mjs prepare        # avant de lancer le serveur : fabrique des discussions factices
node tests/discussions.mjs                # canal : liste, déplacement et ses refus, fiche
node tests/ecran-discussions.mjs          # la vraie page (sur des discussions refabriquées)
node tests/alertes.mjs <projet>           # alertes : règle, canal (fausse API locale), vraie page ; sans modèle
node tests/dictee.mjs <projet> voix.wav "mots attendus"   # dictée : Whisper (installé si besoin), API factice, page
node tests/entre-discussions.mjs          # entre discussions : discussions simulées, vraie adresse /mcp ; sans serveur ni modèle
node tests/questions.mjs                  # fenêtre de questions à onglets (navigateur simulé) ; sans serveur ni modèle
```

Les essais créent des comptes : les lancer avec `DEVWORKSHOP_CONFIG` sur un dossier d'essai, côté serveur et côté
essai. `tests/salon.mjs` joue l'API avec un faux serveur local : aucune API réelle n'y est appelée.

`tests/ecran.mjs` vérifie le comportement de la page, pas sa mise en page : il n'y a pas de navigateur sur le serveur.

La méthode de travail s'essaie aussi dans un vrai navigateur, sur le serveur entier aux fausses IA, quand Playwright
et son Chromium sont là (ils ne sont pas des dépendances du projet) :

```bash
NODE_PATH=<node_modules contenant playwright> node tests/ecran-methode.cjs "$PWD" /tmp/dw-ecran-methode
```

## Brancher une autre IA

Ajouter `serveur/fournisseurs/<nom>.mjs` qui exporte `ouvrir({ compte, dossier, modele, mode, reprise, consigne },
emettre)` et renvoie `{ envoyer, interrompre, reglerModele, reglerMode, repondrePermission, fermer }`, puis le
déclarer dans `serveur/fournisseurs/index.mjs` sous un type de compte. Événements à émettre (champ `t`) :

| `t` | Contenu |
| --- | --- |
| `pret` | `sessionId`, `modele`, `mode`, `dossier` |
| `capacites` | `modeles` [{ id, nom }], `commandes` [{ nom, description, argument }] |
| `utilisateur` | `texte` |
| `delta` | `genre` (`texte` ou `reflexion`), `texte` |
| `assistant` | `blocs` (texte, reflexion, outil), `usage`, `sousAgent` |
| `resultat_outil` | `id`, `contenu`, `erreur` |
| `permission` / `permission_fin` | `id`, `outil`, `entree`, `titre`, `description`, `toujours` |
| `tour` | `ok`, `dureeMs`, `appels`, `coutSession`, `modeles` (jetons par modèle) |
| `contexte` | `utilises`, `max`, `pourcent` |
| `limite` | `statut`, `type`, `utilisation`, `retablieLe` |
| `etat` | `occupe`, `mode`, `modele`, `ferme` |

Codex et Gemini CLI sont installés avec le projet, en versions figées (`package.json`) : leurs adaptateurs lisent
leurs protocoles, une montée de version se fait donc avec un essai.

Junie (JetBrains) ne l'est pas : son paquet npm suit avec des mois de retard et ne fait rien sous Windows. On
l'installe sur le serveur avec l'installateur officiel (`curl -fsSL https://junie.jetbrains.com/install.sh | bash`),
qui le pose dans `~/.local/bin`. Il se connecte par un jeton Junie : la connexion par compte JetBrains renvoie vers une
adresse locale du serveur, injoignable depuis le navigateur. Ses réglages (modèle, mode normal ou plan) passent par
les `configOptions` du protocole ACP ; il n'a pas de mode « tout autoriser » par ce protocole.

## Limites connues (v0.7)

- les discussions enregistrées, leur reprise et « Ranger » ne concernent que le compte Claude du serveur ;
- pas encore essayés de bout en bout avec un vrai modèle : « Retenir pour le projet », et la reprise par Claude
  d'une discussion rangée (l'essai vérifie que son historique est relu depuis le nouveau projet) ;
- jamais essayé avec un compte réel : une connexion menée à son terme, un tour de Codex ou de Gemini (adaptateurs
  écrits d'après leurs protocoles), une vraie API ou un vrai LM Studio ; le bac à sable de Codex démarre
  bien dans ce conteneur (essai d'écriture bloquée), mais n'a pas été vu sur un vrai tour ;
- Codex : le mode (normal ou plan, en lecture seule) se choisit à l'ouverture de la session ;
- une session Codex, Gemini ou Junie envoie chez OpenAI, Google ou JetBrains ce que l'outil lit dans le projet : à réserver aux
  projets où c'est acceptable ;
- LM Studio : l'adresse `localhost` désigne le serveur ; pour un LM Studio sur un poste, donner l'adresse du poste
  et activer son écoute réseau ;
- Gemini et Codex n'indiquent pas de coût ; Gemini n'indique pas de jetons par tour ;

- pas d'images ni de pièces jointes dans la saisie ;
- pas d'explorateur de fichiers ni d'éditeur ; les modifications se lisent dans les cartes d'outils ;
- quelques commandes « / » propres au terminal (couleur, vue épurée…) n'ont pas d'effet ici ;
- les commandes des compétences et des plugins gardent leur description d'origine, signalée comme telle ;
- dictée : essayée avec une voix de synthèse (Windows) et le faux micro de Chromium, pas encore avec une vraie voix
  au micro ; « précis » n'a été mesuré qu'en dehors du serveur ;
- onnxruntime écrit dans le journal du serveur des lignes « pthread_setaffinity_np failed » au chargement du modèle :
  sans conséquence (le conteneur limite les cœurs).

## Licence et dépendances

Dev Workshop est distribué sous licence Apache 2.0 (fichier `LICENSE`), © Deltinfo Studio.

Il pilote des outils qui gardent chacun leur licence et leurs conditions d'usage, et qui demandent chacun un compte
chez leur éditeur :

| Outil | Licence |
| --- | --- |
| Claude Agent SDK et Claude Code (Anthropic) | conditions commerciales d'Anthropic, non libre |
| Codex (OpenAI) | Apache 2.0 |
| Gemini CLI (Google) | Apache 2.0 |
| Junie (JetBrains), installé à part | conditions de JetBrains, non libre |
| ws, marked, jsdom | MIT |
| xterm.js, @lydell/node-pty (terminaux du serveur) | MIT |
| DOMPurify | MPL 2.0 ou Apache 2.0 |
| Dictée, installée à la demande : Transformers.js / ONNX Runtime / modèles Whisper | Apache 2.0 / MIT / MIT |

Dev Workshop n'est affilié ni à Anthropic, ni à OpenAI, ni à Google, ni à JetBrains. Les noms de leurs produits leur appartiennent.

## Code signing policy (politique de signature)

Les versions Windows du logiciel de bureau doivent être signées gratuitement par [SignPath.io](https://signpath.io),
avec un certificat de la [SignPath Foundation](https://signpath.org) (demande en cours ; d'ici là, elles ne sont pas
signées). Seuls les fichiers fabriqués par GitHub Actions à partir de ce dépôt (`.github/workflows/bureau.yml`) sont
signés, et chaque version est approuvée à la main avant signature.

- Auteurs et relecteurs : [Zandino](https://github.com/Zandino). Les contributions extérieures (demandes de fusion)
  sont relues avant d'être fusionnées.
- Approbateurs : [Zandino](https://github.com/Zandino).

Confidentialité : voir [PRIVACY.md](PRIVACY.md). Le logiciel de bureau ne contacte que les serveurs SSH que tu ajoutes
et, pour les mises à jour, `github.com` (désactivable).

## Contribuer, signaler une faille

Voir `CONTRIBUTING.md` et `SECURITY.md`.
