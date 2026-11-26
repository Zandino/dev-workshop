// Environnements d'essai : le serveur de développement du projet (Vite, Next, …), lancé dans le dossier d'une
// discussion (sa copie de travail), sur un port libre du serveur, avec son rechargement à chaud. On le voit sous une
// adresse à lui, http://e-<ticket>.localhost:<port de Dev Workshop>/ : le navigateur envoie tout « *.localhost » vers
// la machine (puis le tunnel du logiciel de bureau), et Dev Workshop aiguille vers le bon serveur de développement,
// comme une entrée (« ingress ») par sous-domaine, sans DNS ni conteneur. Une origine à part, et non un chemin sous
// celle de Dev Workshop : le code du projet ne peut pas lire le jeton d'accès de l'écran. Le ticket, aléatoire, est la
// seule clé de cette adresse (comme pour l'aperçu des fichiers).
// Une commande ne se lance que si la personne l'a vue et acceptée (ordre env_demarrer, depuis l'écran) : elle est
// alors retenue pour le projet, et seule celle-là peut repartir d'elle-même (vérification en fin de tour).
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { assezPour, enMo } from './memoire.mjs';

const PORTS = [5400, 5499];
const MAX_JOURNAL = 64 * 1024;
const DEMARRAGE_MS = 120_000;
// Un serveur de développement prend souvent plusieurs centaines de Mo (Vite ~300, Next bien plus).
export const MEMOIRE_ENV = 700 * 1024 * 1024;
const HOTE = /^e-([a-z0-9]{24})\.localhost(:\d{1,5})?$/;

const environnements = new Map(); // cle (id de discussion) -> env
const parTicket = new Map();

/**
 * Commande proposée pour un projet d'après son package.json, ou null. `{port}` est remplacé au lancement ; la
 * variable PORT est aussi donnée (Next, Create React App, Express la lisent ; Vite non, d'où l'option).
 */
export function detecterCommande(dossier) {
  let scripts = {};
  try {
    scripts = JSON.parse(readFileSync(path.join(dossier, 'package.json'), 'utf8')).scripts || {};
  } catch {
    return null;
  }
  const nom = scripts.dev ? 'dev' : scripts.start ? 'start' : null;
  if (!nom) return null;
  const script = String(scripts[nom]);
  const lancer = nom === 'dev' ? 'npm run dev' : 'npm start';
  if (/\bvite\b/.test(script)) return `${lancer} -- --port {port} --strictPort --host 127.0.0.1`;
  if (/\bnext\b/.test(script)) return `${lancer} -- -p {port} -H 127.0.0.1`;
  if (/\bastro\b/.test(script)) return `${lancer} -- --port {port} --host 127.0.0.1`;
  return lancer;
}

const libre = (port) => new Promise((ok) => {
  const srv = net.createServer();
  srv.once('error', () => ok(false));
  srv.listen(port, '127.0.0.1', () => srv.close(() => ok(true)));
});

async function portLibre() {
  const pris = new Set([...environnements.values()].map((e) => e.port));
  for (let p = PORTS[0]; p <= PORTS[1]; p++) if (!pris.has(p) && (await libre(p))) return p;
  throw new Error('aucun_port_libre');
}

const repond = (port) => new Promise((ok) => {
  const s = net.connect({ host: '127.0.0.1', port });
  s.once('connect', () => { s.destroy(); ok(true); });
  s.once('error', () => ok(false));
  s.setTimeout(1000, () => { s.destroy(); ok(false); });
});

const vue = (e) => e && ({ statut: e.statut, ticket: e.ticket, port: e.port, commande: e.commande, dossier: e.dossier, depuis: e.depuis, code: e.code ?? null, journal: e.journal.slice(-8000) });

export const environnementDe = (cle) => vue(environnements.get(cle));
export const environnementsVivants = () => [...environnements.values()].filter((e) => ['demarrage', 'pret'].includes(e.statut)).length;

/** Arrête l'environnement (tout le groupe de processus : npm, puis le serveur qu'il a lancé). */
export function arreterEnvironnement(cle) {
  const e = environnements.get(cle);
  if (!e) return false;
  environnements.delete(cle);
  parTicket.delete(e.ticket);
  clearInterval(e.veille);
  // Tout le groupe, même si le processus de tête est déjà parti : npm peut mourir et laisser tourner le serveur qu'il
  // a lancé (vécu le 27/11/2026 : un Vite resté sur son port après l'arrêt). Puis SIGKILL pour ce qui résiste.
  const tuer = (sig) => { try { process.kill(process.platform === 'win32' ? e.enfant.pid : -e.enfant.pid, sig); } catch { /* déjà parti */ } };
  tuer('SIGTERM');
  setTimeout(() => tuer('SIGKILL'), 2000);
  e.surChangement?.({ ...vue(e), statut: 'arrete' });
  return true;
}

/**
 * Lance le serveur de développement d'une discussion. `max` : environnements vivants au plus ; `arretMinutes` :
 * arrêt après ce temps sans visite. `surChangement(vue)` : appelé à chaque changement d'état (prêt, arrêté…).
 */
export async function demarrerEnvironnement(cle, { dossier, commande, max = 2, arretMinutes = 30, surChangement = null }) {
  if (environnements.has(cle)) arreterEnvironnement(cle);
  if (!commande || !existsSync(dossier)) throw new Error('environnement_sans_commande');
  if (environnementsVivants() >= max) throw new Error('trop_d_environnements');
  if (!assezPour(0, MEMOIRE_ENV)) throw new Error('memoire_insuffisante');
  const port = await portLibre();
  const ticket = randomBytes(12).toString('hex'); // 24 caractères, 96 bits : un nom d'hôte en minuscules
  const ligne = commande.replaceAll('{port}', String(port));
  const enfant = spawn(ligne, {
    cwd: dossier,
    shell: true,
    detached: process.platform !== 'win32', // son propre groupe : on l'arrête avec tout ce qu'il a lancé
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', BROWSER: 'none', FORCE_COLOR: '0', NO_COLOR: '1' },
  });
  const e = { cle, port, ticket, commande, dossier, enfant, statut: 'demarrage', depuis: Date.now(), dernier: Date.now(), journal: '', surChangement, code: null };
  const noter = (d) => {
    e.journal = (e.journal + d.toString()).slice(-MAX_JOURNAL);
  };
  enfant.stdout.on('data', noter);
  enfant.stderr.on('data', noter);
  enfant.on('exit', (code) => {
    e.code = code;
    if (environnements.get(cle) !== e) return;
    e.statut = 'arrete';
    environnements.delete(cle);
    parTicket.delete(ticket);
    clearInterval(e.veille);
    surChangement?.(vue(e));
  });
  enfant.on('error', (err) => noter(`\n${err.message}\n`));
  environnements.set(cle, e);
  parTicket.set(ticket, e);
  surChangement?.(vue(e));
  // Prêt quand le port répond ; arrêté après `arretMinutes` sans visite.
  e.veille = setInterval(async () => {
    if (e.statut === 'demarrage') {
      if (await repond(port)) {
        e.statut = 'pret';
        surChangement?.(vue(e));
      } else if (Date.now() - e.depuis > DEMARRAGE_MS) {
        noter(`\n[Dev Workshop] le port ${port} ne répond pas après ${DEMARRAGE_MS / 1000} s : arrêt.\n`);
        arreterEnvironnement(cle);
      }
    } else if (Date.now() - e.dernier > arretMinutes * 60_000) {
      noter(`\n[Dev Workshop] ${arretMinutes} min sans visite : arrêt.\n`);
      arreterEnvironnement(cle);
    }
  }, 500);
  e.veille.unref();
  return vue(e);
}

/** Attend qu'un environnement soit prêt (vérification en fin de tour) ; rend sa vue, ou null s'il s'est arrêté. */
export async function attendrePret(cle, delai = DEMARRAGE_MS) {
  const fin = Date.now() + delai;
  while (Date.now() < fin) {
    const e = environnements.get(cle);
    if (!e) return null;
    if (e.statut === 'pret') return vue(e);
    await new Promise((r) => setTimeout(r, 300));
  }
  return null;
}

/** L'environnement que désigne l'en-tête Host d'une requête (e-<ticket>.localhost), ou null. */
export function environnementDeLHote(hote) {
  const m = HOTE.exec(String(hote || '').toLowerCase());
  return m ? parTicket.get(m[1]) || null : null;
}
export const estHoteEnvironnement = (hote) => HOTE.test(String(hote || '').toLowerCase());

/** Adresse locale du serveur de développement d'un environnement (vérification, depuis le serveur même). */
export const adresseLocale = (cle) => {
  const e = environnements.get(cle);
  return e ? `http://127.0.0.1:${e.port}` : null;
};

// Le serveur de développement voit une requête faite à lui-même : Vite et d'autres refusent un nom d'hôte inconnu
// (« Blocked request. This host is not allowed ») et une origine étrangère sur leur WebSocket de rechargement.
function entetesVers(e, req) {
  const h = { ...req.headers, host: `127.0.0.1:${e.port}`, 'x-forwarded-host': req.headers.host, 'x-forwarded-proto': 'http' };
  if (h.origin) h.origin = `http://127.0.0.1:${e.port}`;
  if (h.referer) h.referer = String(h.referer).replace(/^https?:\/\/[^/]+/, `http://127.0.0.1:${e.port}`);
  return h;
}

const PAGE_ATTENTE = (e) => `<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="2"><title>Démarrage…</title><body style="font:15px system-ui;padding:2em;color:#444">${e ? 'Le serveur de développement démarre… (la page se recharge seule)' : 'Cet environnement est arrêté. Relance-le depuis Dev Workshop.'}</body>`;

/** Requête HTTP vers un environnement : relayée telle quelle. Rend vrai si l'hôte est celui d'un environnement. */
export function servirEnvironnement(req, res) {
  if (!estHoteEnvironnement(req.headers.host)) return false;
  const e = environnementDeLHote(req.headers.host);
  if (!e || e.statut !== 'pret') {
    res.writeHead(e ? 503 : 404, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(PAGE_ATTENTE(e));
    return true;
  }
  e.dernier = Date.now();
  const vers = http.request({ host: '127.0.0.1', port: e.port, method: req.method, path: req.url, headers: entetesVers(e, req) }, (r) => {
    res.writeHead(r.statusCode || 502, r.headers);
    r.pipe(res);
  });
  vers.on('error', () => {
    if (!res.headersSent) res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Serveur de développement injoignable.');
  });
  req.pipe(vers);
  return true;
}

/** WebSocket (rechargement à chaud) vers un environnement : la demande est rejouée vers son port, puis reliée. */
export function relayerMiseANiveau(req, socket, tete) {
  if (!estHoteEnvironnement(req.headers.host)) return false;
  const e = environnementDeLHote(req.headers.host);
  if (!e || e.statut !== 'pret') {
    socket.end('HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\n\r\n');
    return true;
  }
  e.dernier = Date.now();
  const amont = net.connect({ host: '127.0.0.1', port: e.port }, () => {
    const h = entetesVers(e, req);
    const lignes = [`${req.method} ${req.url} HTTP/1.1`];
    for (let i = 0; i < req.rawHeaders.length; i += 2) {
      const nom = req.rawHeaders[i];
      const cle = nom.toLowerCase();
      lignes.push(`${nom}: ${['host', 'origin'].includes(cle) ? h[cle] : req.rawHeaders[i + 1]}`);
    }
    amont.write(lignes.join('\r\n') + '\r\n\r\n');
    if (tete?.length) amont.write(tete);
    socket.pipe(amont).pipe(socket);
  });
  const couper = () => { amont.destroy(); socket.destroy(); };
  amont.on('error', couper);
  socket.on('error', couper);
  return true;
}

export function arreterTous() {
  for (const cle of [...environnements.keys()]) arreterEnvironnement(cle);
}

export const etatMemoireEnv = () => `${enMo(MEMOIRE_ENV)} Mo`;
