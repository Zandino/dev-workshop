// Faux Junie (ACP sur l'entrée et la sortie standard), pour tests/junie.mjs. Il reprend ce que le vrai Junie 4171.7 a
// répondu le 27/11/2026 : réglages dans configOptions (model groupé, mode default/plan), `session/set_model` refusé,
// session ouverte même avec un jeton faux ; au premier message seulement, `_auth/status_update` kind « none » puis
// fin en « cancelled » (ou, selon le moment, l'erreur « Authentication is required… »). Jetons : absent = refus à
// l'ouverture ; « refuse » = annulé après le signal ; « erreur » = erreur d'authentification au message ; autre = bon.
// Il note ce qu'il reçoit (une ligne JSON par événement) dans le fichier DEVWORKSHOP_FAUX_JOURNAL.
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const jeton = process.env.JUNIE_API_KEY || null;
const noter = (o) => process.env.DEVWORKSHOP_FAUX_JOURNAL && appendFileSync(process.env.DEVWORKSHOP_FAUX_JOURNAL, JSON.stringify(o) + '\n');
const ecrire = (o) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...o }) + '\n');
const AUTH_REQUISE = { code: -32000, message: 'Authentication is required before this operation can be performed.' };

const regles = path.join(process.env.JUNIE_HOME || '', 'AGENTS.md');
noter({ lancement: { argv: process.argv.slice(2), junieHome: process.env.JUNIE_HOME || null, jeton: Boolean(jeton), agents: existsSync(regles) ? readFileSync(regles, 'utf8') : null } });

const reglages = { model: 'mix.normal', mode: 'default' };
const configOptions = () => [
  { type: 'select', id: 'mode', name: 'Mode', currentValue: reglages.mode, options: [{ value: 'default', name: 'Default' }, { value: 'plan', name: 'Plan' }] },
  {
    type: 'select', id: 'model', name: 'Model', category: 'model', currentValue: reglages.model, options: [
      { group: 'default', name: 'Default', options: [
        { value: 'mix.normal', name: 'Normal', _meta: { jetbrains: { air: { modelDisplayName: 'GPT-6.1 Terra' } } } },
        { value: 'mix.hard', name: 'Hard', _meta: { jetbrains: { air: { modelDisplayName: 'Claude Opus 5.5' } } } },
      ] },
      { group: 'jetbrains-ai', name: 'JetBrains AI', options: [{ value: 'v1:12:jetbrains-ai:claude-sonnet-5-5', name: 'Claude Sonnet 5.5' }] },
    ],
  },
];
const valeurs = (id) => configOptions().find((o) => o.id === id).options.flatMap((x) => x.options || [x]).map((v) => v.value);

let session = null;
const attentes = new Map();
let prochain = 1000;
const demanderAuClient = (method, params) => new Promise((resoudre) => {
  const id = prochain++;
  attentes.set(id, resoudre);
  ecrire({ id, method, params });
});

async function traiter(m) {
  if (m.id !== undefined && !m.method) {
    attentes.get(m.id)?.(m.result);
    attentes.delete(m.id);
    return;
  }
  noter({ recu: m.method, params: m.method === 'session/prompt' ? { texte: m.params.prompt?.[0]?.text } : m.params });
  const repondre = (result) => ecrire({ id: m.id, result });
  const refuser = (error) => ecrire({ id: m.id, error });
  switch (m.method) {
    case 'initialize':
      return repondre({ protocolVersion: 1, agentCapabilities: { loadSession: true, promptCapabilities: { image: true }, mcpCapabilities: { http: true, sse: true } }, authMethods: [{ type: 'agent', id: 'jetbrains-account', name: 'Junie Account' }], agentInfo: { name: '@jetbrains/junie', title: 'Junie' } });
    case 'session/new':
      if (!jeton) return refuser(AUTH_REQUISE);
      session = 'session-essai-0001';
      repondre({ sessionId: session, configOptions: configOptions() });
      ecrire({ method: '_auth/status_update', params: { authStatus: { kind: 'api_key', label: 'JetBrains AI' }, sessionId: session } });
      return;
    case 'session/set_config_option':
      if (!valeurs(m.params.configId).includes(m.params.value)) return refuser({ code: -32602, message: `Unsupported value '${m.params.value}'` });
      reglages[m.params.configId] = m.params.value;
      return repondre({ configOptions: configOptions() });
    case 'session/set_model':
      return refuser({ code: -32602, message: `Unsupported Junie model '${m.params.modelId}'` });
    case 'session/prompt': {
      if (jeton === 'erreur') return refuser(AUTH_REQUISE);
      if (jeton === 'refuse') {
        for (const kind of ['none', 'api_key', 'none']) ecrire({ method: '_auth/status_update', params: { authStatus: { kind }, sessionId: session } });
        await new Promise((r) => setTimeout(r, 300));
        return repondre({ stopReason: 'cancelled' });
      }
      const texte = m.params.prompt?.[0]?.text || '';
      if (/commande/.test(texte)) {
        const tool = { toolCallId: 't1', title: 'ls -la', kind: 'execute', rawInput: { command: 'ls -la' } };
        ecrire({ method: 'session/update', params: { sessionId: session, update: { sessionUpdate: 'tool_call', ...tool } } });
        const r = await demanderAuClient('session/request_permission', { sessionId: session, toolCall: tool, options: [{ optionId: 'oui', kind: 'allow_once', name: 'Allow' }, { optionId: 'non', kind: 'reject_once', name: 'Reject' }] });
        noter({ permission: r });
        ecrire({ method: 'session/update', params: { sessionId: session, update: { sessionUpdate: 'tool_call_update', toolCallId: 't1', status: 'completed', content: [{ type: 'content', content: { type: 'text', text: 'total 0' } }] } } });
      }
      ecrire({ method: 'session/update', params: { sessionId: session, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: `Réponse de ${reglages.model} en mode ${reglages.mode}` } } } });
      return repondre({ stopReason: 'end_turn' });
    }
    case 'session/cancel':
      return;
    default:
      return refuser({ code: -32601, message: 'méthode inconnue' });
  }
}

let reste = '';
process.stdin.on('data', (d) => {
  reste += d;
  const lignes = reste.split('\n');
  reste = lignes.pop();
  for (const l of lignes) if (l.trim()) traiter(JSON.parse(l));
});
