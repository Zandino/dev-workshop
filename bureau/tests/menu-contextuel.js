// Menu du clic droit (src/menu-contextuel.js) : son contenu selon l'endroit du clic, puis, sous Electron, qu'il coupe,
// copie et colle vraiment dans une page isolée comme celles du serveur (le presse-papiers est remis comme avant ; Electron 45 : lecture et écriture asynchrones).
//   node tests/menu-contextuel.js                 (contenu seul)
//   npx electron tests/menu-contextuel.js         (contenu + vrai copier-coller, dans une fenêtre cachée jetable)
const { modeleMenu } = require('../src/menu-contextuel');
const { choisirLangue, t } = require('../src/textes');

choisirLangue('fr');
const bilan = [];
const noter = (nom, ok, detail = '') => {
  bilan.push(Boolean(ok));
  console.log(`${ok ? 'OK  ' : 'ÉCHEC'} ${nom}${detail ? ' — ' + detail : ''}`);
};
const resume = (items) => items.map((i) => (i.type === 'separator' ? '|' : `${i.label}${i.enabled === false ? '(gris)' : ''}`)).join(' ');
const tous = { canCut: true, canCopy: true, canPaste: true, canSelectAll: true };

const champVide = modeleMenu({ isEditable: true, selectionText: '', editFlags: tous }, t);
noter('champ de saisie vide : coller possible, couper/copier grisés', resume(champVide) === 'Couper(gris) Copier(gris) Coller | Tout sélectionner', resume(champVide));
const champSel = modeleMenu({ isEditable: true, selectionText: 'abc', editFlags: tous }, t);
noter('texte sélectionné dans un champ : couper, copier, coller', resume(champSel) === 'Couper Copier Coller | Tout sélectionner', resume(champSel));
const texte = modeleMenu({ isEditable: false, selectionText: 'une réponse', editFlags: tous }, t);
noter('texte sélectionné dans la conversation : copier', resume(texte) === 'Copier | Tout sélectionner', resume(texte));
const rien = modeleMenu({ isEditable: false, selectionText: '  ', editFlags: {} }, t);
noter('rien de sélectionné : copier grisé, le menu s’ouvre quand même', resume(rien) === 'Copier(gris) | Tout sélectionner', resume(rien));
const lien = modeleMenu({ isEditable: false, selectionText: '', linkURL: 'https://example.org/a' }, t);
noter('sur un lien web : copier son adresse', lien[0].action === 'copier_lien' && lien[0].lien === 'https://example.org/a');
noter('lien « # » (chemin de fichier) : pas d’adresse à copier', !modeleMenu({ linkURL: 'javascript:void(0)' }, t).some((i) => i.action));
const faute = modeleMenu({ isEditable: true, misspelledWord: 'bonjoure', dictionarySuggestions: ['bonjour', 'bonjours'], editFlags: tous }, t);
noter('mot mal orthographié : les corrections d’abord', faute[0].mot === 'bonjour' && faute[1].mot === 'bonjours' && faute[2].type === 'separator');

function fin() {
  const echecs = bilan.filter((x) => !x).length;
  console.log(`${bilan.length - echecs}/${bilan.length} vérifications réussies.`);
  return echecs;
}

if (!process.versions.electron) process.exit(fin());
else {
  const { app, BrowserWindow, Menu, clipboard } = require('electron');
  const { brancherMenuContextuel } = require('../src/menu-contextuel');
  app.whenReady().then(async () => {
    const avant = await clipboard.readText();
    try {
      const w = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false } });
      brancherMenuContextuel(w.webContents, t);
      await w.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent('<textarea id="a">bonjour Dev Workshop</textarea><p id="p">texte de la conversation</p>'));
      let menu = null;
      const popup = Menu.prototype.popup;
      Menu.prototype.popup = function () { menu = this; };
      const cliquer = async (params, libelle) => {
        menu = null;
        w.webContents.emit('context-menu', {}, params);
        const item = menu?.items.find((i) => i.label === libelle);
        if (!item) return false;
        item.click(undefined, w, w.webContents);
        await new Promise((r) => setTimeout(r, 300));
        return true;
      };
      const js = (code) => w.webContents.executeJavaScript(code);
      await js("const a = document.getElementById('a'); a.focus(); a.setSelectionRange(0, 7); true");
      await cliquer({ isEditable: true, selectionText: 'bonjour', editFlags: tous }, 'Copier');
      const lu1 = await clipboard.readText();
      noter('Electron : « Copier » met la sélection dans le presse-papiers', lu1 === 'bonjour', JSON.stringify(lu1));
      await js("a.setSelectionRange(a.value.length, a.value.length); true");
      await clipboard.writeText(' collé');
      await cliquer({ isEditable: true, selectionText: '', editFlags: tous }, 'Coller');
      const v = await js('a.value');
      noter('Electron : « Coller » colle dans le champ (page isolée, sans droit de lecture)', v === 'bonjour Dev Workshop collé', JSON.stringify(v));
      await js("a.setSelectionRange(0, 8); true");
      await cliquer({ isEditable: true, selectionText: 'bonjour ', editFlags: tous }, 'Couper');
      noter('Electron : « Couper » retire le texte et le copie', (await js('a.value')) === 'Dev Workshop collé' && (await clipboard.readText()) === 'bonjour ');
      await js("document.activeElement.blur(); getSelection().selectAllChildren(document.getElementById('p')); true");
      await cliquer({ isEditable: false, selectionText: 'texte de la conversation', editFlags: tous }, 'Copier');
      const lu2 = await clipboard.readText();
      noter('Electron : « Copier » un texte de la conversation', lu2.trim() === 'texte de la conversation', JSON.stringify(lu2));
      await cliquer({ isEditable: false, selectionText: '', linkURL: 'https://example.org/page' }, 'Copier l’adresse du lien');
      const lu3 = await clipboard.readText();
      noter('Electron : « Copier l’adresse du lien »', lu3 === 'https://example.org/page', JSON.stringify(lu3));
      Menu.prototype.popup = popup;
    } finally {
      await clipboard.writeText(avant);
    }
    const echecs = fin();
    app.exit(echecs);
  });
}
