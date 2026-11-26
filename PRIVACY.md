# Privacy policy / Politique de confidentialité

*Français plus bas.*

Dev Workshop has no analytics, no telemetry and no account with us. The project runs no server of its own: nothing is
sent to the Dev Workshop authors.

## Desktop app (`bureau/`)

- **Your servers.** The app connects, over your system `ssh`, only to the servers you add yourself. Their list is kept
  in your user data folder, on your computer.
- **Update checks.** On Windows and Linux (AppImage), the app contacts `github.com` at start and every six hours to see
  whether a newer release exists, and downloads it from GitHub if so. GitHub receives what any web request carries
  (your IP address, the app version in the request). GitHub's own privacy statement applies:
  <https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement>.
  **To turn it off:** untick « Check for updates » at the bottom of the app's home window. You can still check by hand
  from Help › Check for updates. On macOS the app never checks on its own.
- **Installing on a server.** Only when you click « Install on this server »: your server downloads Node.js from
  `nodejs.org` (if it has none; checksum verified) and Dev Workshop from GitHub (`codeload.github.com`).
- **SSH key.** The getting-started guide can create a key in your `~/.ssh` folder and open a terminal that copies the
  public part to your server. The server password is typed in that terminal only; the app never sees it.
- **Links** from the workshop open in your usual web browser.

## Server (`serveur/`)

The server runs on your own machine. It sends your messages, and the files you attach or let an AI read, only to the
AI services whose accounts or keys you connect (Anthropic, OpenAI, Google, GitHub, JetBrains, or the API address you enter), and
it starts only the connectors (MCP servers) you add. Each of those services has its own privacy policy. Starting a
connector with `npx` downloads its package from the npm registry.

**Live team voices.** Natural voices run on your server (Piper): the text the AIs say is turned into speech there
and sent only to your screen. Installing them (your click) downloads Piper from PyPI and the voice models from Hugging
Face (`huggingface.co`); no text is sent there.

**Working method.** The end-of-turn check and the test environments run on your server (headless Chromium, the
project's own dev server) and send nothing elsewhere. Following a PR and listing issues call GitHub through the `gh`
tool signed in on your server, only for projects that have a working copy with a PR, or when you ask for issues;
what the AI then receives (comments, issue text) goes to its provider, like your messages.

**Conversation memory.** It is stored on your server (`memoires/` in the settings folder) and given to the
conversation's AIs: it therefore goes to their providers, like your messages.

**Between conversations.** An AI can read the other open conversations (titles, your requests and the AIs' answers,
all projects) and send them messages. What it reads or receives this way goes to that AI's provider: a Codex or
Gemini conversation that reads a Claude one sends that text to OpenAI or Google.

**Dictation (🎤).** The microphone is used only while you dictate, after you click 🎤; the desktop app grants the page
the microphone and nothing else (no camera, no screen). What you say is turned into text in the message box, and
nothing is sent to an AI before you press Send. With the default engine, Whisper, the voice is transcribed on your
server and goes nowhere else. Installing it (your click) downloads the transcription library from the npm registry,
and its first use downloads the Whisper model from Hugging Face (`huggingface.co`); no audio is sent there. If you
choose an API account as the dictation engine instead, the recording is sent to that provider's transcription
service, under its own privacy policy.

---

## Français

Dev Workshop n'a ni mesure d'audience, ni télémétrie, ni compte chez nous. Le projet n'a aucun serveur à lui : rien
n'est envoyé à ses auteurs.

### Logiciel de bureau (`bureau/`)

- **Tes serveurs.** Le logiciel se connecte, par le `ssh` du système, aux seuls serveurs que tu ajoutes. Leur liste
  reste sur ton poste, dans ton dossier d'application.
- **Mises à jour.** Sous Windows et Linux (AppImage), le logiciel interroge `github.com` au démarrage puis toutes les
  six heures pour savoir s'il existe une nouvelle version, et la télécharge depuis GitHub le cas échéant. GitHub reçoit
  ce que porte toute requête web (adresse IP, version du logiciel). La politique de confidentialité de GitHub
  s'applique (lien ci-dessus).
  **Pour la couper :** décocher « Vérifier les mises à jour » en bas de la fenêtre d'accueil. La vérification reste
  possible à la main (Aide › Rechercher des mises à jour). Sous macOS, le logiciel ne vérifie jamais de lui-même.
- **Installation sur un serveur.** Seulement quand tu cliques « Installer sur ce serveur » : ton serveur télécharge
  Node.js depuis `nodejs.org` (s'il n'en a pas ; empreinte vérifiée) et Dev Workshop depuis GitHub
  (`codeload.github.com`).
- **Clé SSH.** Le guide de démarrage peut créer une clé dans ton dossier `~/.ssh` et ouvrir un terminal qui en copie
  la partie publique sur ton serveur. Le mot de passe du serveur se tape dans ce terminal seulement ; le logiciel ne
  le voit jamais.
- **Les liens** de l'atelier s'ouvrent dans ton navigateur habituel.

### Serveur (`serveur/`)

Le serveur tourne sur ta machine. Il envoie tes messages, et les fichiers joints ou lus par une IA, aux seuls services
d'IA dont tu branches le compte ou la clé (Anthropic, OpenAI, Google, GitHub, JetBrains, ou l'adresse d'API que tu indiques), et
ne démarre que les connecteurs (serveurs MCP) que tu ajoutes. Chacun a sa propre politique de confidentialité. Démarrer
un connecteur avec `npx` télécharge son paquet depuis le registre npm.

**Voix de l'équipe en direct.** Les voix naturelles tournent sur ton serveur (Piper) : le texte que disent les IA y
devient de la parole et ne part que vers ton écran. Leur installation (sur ton clic) télécharge Piper depuis PyPI et les
voix depuis Hugging Face (`huggingface.co`) ; aucun texte n'y est envoyé.

**Méthode de travail.** La vérification en fin de tour et les environnements d'essai tournent sur ton serveur
(Chromium sans écran, le serveur de développement du projet) et n'envoient rien ailleurs. Le suivi d'une PR et la
liste des tickets interrogent GitHub par l'outil `gh` connecté sur ton serveur, seulement pour les projets qui ont une
copie de travail avec une PR, ou quand tu demandes les tickets ; ce que l'IA en reçoit (commentaires, texte du
ticket) part chez son fournisseur, comme tes messages.

**Mémoire des discussions.** Elle est rangée sur ton serveur (dossier `memoires/` des réglages) et donnée aux IA de
la discussion : elle part donc chez leurs fournisseurs, comme tes messages.

**Entre discussions.** Une IA peut lire les autres discussions ouvertes (titres, tes demandes et les réponses des IA,
tous projets) et leur écrire. Ce qu'elle lit ou reçoit ainsi part chez son fournisseur : une discussion Codex ou
Gemini qui en lit une de Claude envoie ce texte à OpenAI ou à Google.

**Dictée (🎤).** Le micro ne sert que pendant une dictée, après ton clic sur 🎤 ; le logiciel de bureau accorde à la
page le micro et rien d'autre (ni caméra, ni écran). Ce que tu dis devient du texte dans la zone de saisie, et rien ne
part vers une IA avant que tu cliques « Envoyer ». Avec le moteur par défaut, Whisper, la voix est transcrite sur ton
serveur et ne va nulle part ailleurs. Son installation (sur ton clic) télécharge la bibliothèque de transcription
depuis le registre npm, et son premier usage télécharge le modèle Whisper depuis Hugging Face (`huggingface.co`) ;
aucun son n'y est envoyé. Si tu choisis plutôt un compte API comme moteur de dictée, l'enregistrement part chez ce
fournisseur, pour sa transcription, sous sa propre politique de confidentialité.
