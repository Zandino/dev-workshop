// Navigateur sans écran pour la vérification en fin de tour : Chromium piloté directement par son protocole de
// débogage (CDP, par WebSocket), sans dépendance de plus. On charge des pages, on relève ce qui ne va pas (erreurs
// JavaScript, messages d'erreur de la console, requêtes en échec, réponses 4xx/5xx) et on garde une capture.
// Chromium vient de l'installation de Playwright si elle existe (connecteur « navigateur »), sinon du système.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';

/** Chemin de Chromium, ou null. DEVWORKSHOP_CHROMIUM le remplace. */
export function chromium() {
  if (process.env.DEVWORKSHOP_CHROMIUM) return existsSync(process.env.DEVWORKSHOP_CHROMIUM) ? process.env.DEVWORKSHOP_CHROMIUM : null;
  const cache = path.join(homedir(), '.cache', 'ms-playwright');
  const candidats = [];
  try {
    for (const d of readdirSync(cache).sort().reverse()) {
      if (d.startsWith('chromium_headless_shell-')) candidats.push(path.join(cache, d, 'chrome-linux', 'headless_shell'), path.join(cache, d, 'chrome-headless-shell-linux64', 'chrome-headless-shell'));
      if (d.startsWith('chromium-')) candidats.push(path.join(cache, d, 'chrome-linux', 'chrome'), path.join(cache, d, 'chrome-linux64', 'chrome'));
    }
  } catch { /* pas de Playwright */ }
  candidats.push('/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable');
  return candidats.find((c) => existsSync(c)) || null;
}

/** ffmpeg (celui de Playwright, sinon du système), pour la vidéo des preuves ; null s'il n'y en a pas. */
export function ffmpeg() {
  const cache = path.join(homedir(), '.cache', 'ms-playwright');
  try {
    for (const d of readdirSync(cache)) {
      if (d.startsWith('ffmpeg-')) {
        const f = path.join(cache, d, 'ffmpeg-linux');
        if (existsSync(f)) return f;
      }
    }
  } catch { /* rien */ }
  return ['/usr/bin/ffmpeg', '/usr/local/bin/ffmpeg'].find((c) => existsSync(c)) || null;
}

const pause = (ms) => new Promise((r) => setTimeout(r, ms));

/** Lance Chromium sans écran ; rend { cdp(méthode, params, session), sur(nom, f), fermer() }. */
async function lancer() {
  const binaire = chromium();
  if (!binaire) throw new Error('navigateur_absent');
  const profil = mkdtempSync(path.join(tmpdir(), 'dw-nav-'));
  const enfant = spawn(binaire, [
    '--headless=new', '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--disable-dev-shm-usage',
    '--disable-extensions', '--mute-audio', '--remote-debugging-port=0', `--user-data-dir=${profil}`, '--window-size=1280,800', 'about:blank',
  ], { stdio: 'ignore' });
  const fermer = () => {
    try { enfant.kill('SIGKILL'); } catch { /* parti */ }
    setTimeout(() => rmSync(profil, { recursive: true, force: true }), 500).unref();
  };
  let port = null;
  for (let i = 0; i < 100 && !port; i++) {
    await pause(100);
    try { port = readFileSync(path.join(profil, 'DevToolsActivePort'), 'utf8').split('\n')[0].trim(); } catch { /* pas encore */ }
    if (enfant.exitCode !== null) break;
  }
  if (!port) { fermer(); throw new Error('navigateur_injoignable'); }
  const version = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
  const ws = new WebSocket(version.webSocketDebuggerUrl, { maxPayload: 64 * 1024 * 1024 });
  await new Promise((ok, ko) => { ws.once('open', ok); ws.once('error', ko); });
  let id = 0;
  const attentes = new Map();
  const ecoutes = [];
  ws.on('message', (d) => {
    const m = JSON.parse(d.toString());
    if (m.id && attentes.has(m.id)) {
      const a = attentes.get(m.id);
      attentes.delete(m.id);
      if (m.error) a.ko(new Error(m.error.message)); else a.ok(m.result);
    } else if (m.method) for (const f of ecoutes) f(m.method, m.params, m.sessionId);
  });
  const cdp = (method, params = {}, sessionId) => new Promise((ok, ko) => {
    const n = ++id;
    attentes.set(n, { ok, ko });
    ws.send(JSON.stringify({ id: n, method, params, ...(sessionId ? { sessionId } : {}) }));
    setTimeout(() => attentes.has(n) && (attentes.delete(n), ko(new Error(`delai ${method}`))), 30000).unref();
  });
  return { cdp, sur: (f) => ecoutes.push(f), fermer: () => { try { ws.close(); } catch { /* fermé */ } fermer(); } };
}

/**
 * Charge chaque adresse et rend { pages: [{ adresse, statut, erreurs: [texte], titre, capture (PNG base64) }],
 * video (chemin d'un .webm) }. `video` : chemin où enregistrer la vidéo du passage (avec ffmpeg), ou null.
 */
export async function verifierPages(adresses, { attenteMs = 1500, video = null } = {}) {
  const nav = await lancer();
  const resultats = [];
  const images = [];
  try {
    const { targetId } = await nav.cdp('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await nav.cdp('Target.attachToTarget', { targetId, flatten: true });
    const s = (m, p) => nav.cdp(m, p, sessionId);
    let courant = null;
    nav.sur((methode, p, sid) => {
      if (sid !== sessionId || !courant) return;
      if (methode === 'Runtime.exceptionThrown') courant.erreurs.push(`Erreur JavaScript : ${p.exceptionDetails?.exception?.description || p.exceptionDetails?.text || '?'}`.slice(0, 600));
      else if (methode === 'Runtime.consoleAPICalled' && p.type === 'error') courant.erreurs.push(`console.error : ${(p.args || []).map((a) => a.value ?? a.description ?? '').join(' ')}`.slice(0, 600));
      else if (methode === 'Network.loadingFailed' && !p.canceled) courant.erreurs.push(`Requête en échec : ${courant.urls.get(p.requestId) || '?'} (${p.errorText})`.slice(0, 600));
      else if (methode === 'Network.requestWillBeSent') courant.urls.set(p.requestId, p.request?.url);
      else if (methode === 'Network.responseReceived') {
        if (p.type === 'Document' && courant.statut == null) courant.statut = p.response.status;
        if (p.response.status >= 400 && !/favicon\.ico$/.test(p.response.url)) courant.erreurs.push(`Réponse ${p.response.status} : ${p.response.url}`.slice(0, 600));
      } else if (methode === 'Page.loadEventFired') courant.charge = true;
    });
    await Promise.all(['Page.enable', 'Runtime.enable', 'Network.enable'].map((m) => s(m)));
    await s('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    for (const adresse of adresses) {
      courant = { adresse, statut: null, erreurs: [], urls: new Map(), charge: false };
      try {
        const r = await s('Page.navigate', { url: adresse });
        if (r.errorText) courant.erreurs.push(`Page injoignable : ${r.errorText}`);
        for (let i = 0; i < 300 && !courant.charge && !r.errorText; i++) await pause(100);
        if (!courant.charge && !r.errorText) courant.erreurs.push('La page ne finit pas de se charger (30 s).');
        // Scripts qui démarrent après le chargement ; pour la vidéo, une image toutes les 400 ms pendant ce temps (le
        // « screencast » du protocole ne donne rien avec le Chromium sans écran de Playwright, relevé le 27/11/2026).
        for (let t = 0; t < attenteMs; t += 400) {
          if (video) {
            const im = await s('Page.captureScreenshot', { format: 'jpeg', quality: 70 }).catch(() => null);
            if (im?.data) images.push(im.data);
          }
          await pause(400);
        }
        const titre = await s('Runtime.evaluate', { expression: 'document.title', returnByValue: true }).catch(() => null);
        const vide = await s('Runtime.evaluate', { expression: '(document.body?.innerText || "").trim().length === 0 && document.body?.children.length === 0', returnByValue: true }).catch(() => null);
        if (vide?.result?.value === true) courant.erreurs.push('La page est vide (aucun contenu affiché).');
        const capture = await s('Page.captureScreenshot', { format: 'png' }).catch(() => null);
        resultats.push({ adresse, statut: courant.statut, erreurs: [...new Set(courant.erreurs)].slice(0, 20), titre: titre?.result?.value || '', capture: capture?.data || null });
      } catch (e) {
        resultats.push({ adresse, statut: null, erreurs: [`Navigateur : ${e.message}`], titre: '', capture: null });
      }
    }
  } finally {
    nav.fermer();
  }
  return { pages: resultats, video: video && images.length ? await assemblerVideo(images, video) : null };
}

/** Images JPEG (base64) en vidéo .webm (VP9 : le seul encodeur du ffmpeg de Playwright), avec ffmpeg ; null s'il manque. */
async function assemblerVideo(images, sortie) {
  const f = ffmpeg();
  if (!f) return null;
  // Le ffmpeg de Playwright est réduit : seulement « image2pipe » en entrée, par le protocole « pipe:0 » (« - » y
  // donne « Protocol not found »), l'image JPEG en décodeur et VP9 en encodeur (relevé le 27/11/2026).
  return new Promise((ok) => {
    const p = spawn(f, ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', '2.5', '-c:v', 'mjpeg', '-i', 'pipe:0', '-c:v', 'libvpx-vp9', '-deadline', 'realtime', '-cpu-used', '8', '-b:v', '1M', '-pix_fmt', 'yuv420p', sortie], { stdio: ['pipe', 'ignore', 'ignore'] });
    p.on('exit', (code) => ok(code === 0 && existsSync(sortie) ? sortie : null));
    p.on('error', () => ok(null));
    p.stdin.on('error', () => {});
    for (const im of images) p.stdin.write(Buffer.from(im, 'base64'));
    p.stdin.end();
  });
}
