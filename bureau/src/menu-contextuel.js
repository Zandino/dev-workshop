// Menu du clic droit : couper, copier, coller, tout sélectionner, copier l'adresse d'un lien, corrections d'orthographe.
// Electron n'en montre aucun par défaut : sans lui, le clic droit ne faisait rien (relevé le 09/12/2026), et coller
// n'était possible qu'au clavier. Branché sur toutes les fenêtres (principal.js), pages du serveur comprises : coller
// passe par le logiciel (webContents.paste), sans donner à la page le droit de lire le presse-papiers.

/** Le modèle du menu pour un clic droit (`params` de l'événement « context-menu ») ; fonction pure, sans Electron. */
function modeleMenu(params, t) {
  const p = params || {};
  const f = p.editFlags || {};
  const selection = String(p.selectionText || '').trim();
  const items = [];
  const suggestions = (p.dictionarySuggestions || []).slice(0, 5);
  if (p.isEditable && p.misspelledWord) {
    for (const mot of suggestions) items.push({ label: mot, action: 'corriger', mot });
    if (!suggestions.length) items.push({ label: t('ctx_aucune_suggestion'), enabled: false });
    items.push({ type: 'separator' });
  }
  if (/^https?:\/\//i.test(String(p.linkURL || ''))) {
    items.push({ label: t('ctx_copier_lien'), action: 'copier_lien', lien: p.linkURL }, { type: 'separator' });
  }
  if (p.isEditable) {
    items.push(
      { label: t('ctx_couper'), role: 'cut', enabled: f.canCut !== false && Boolean(selection) },
      { label: t('ctx_copier'), role: 'copy', enabled: f.canCopy !== false && Boolean(selection) },
      { label: t('ctx_coller'), role: 'paste', enabled: f.canPaste !== false },
    );
  } else {
    items.push({ label: t('ctx_copier'), role: 'copy', enabled: Boolean(selection) });
  }
  items.push({ type: 'separator' }, { label: t('ctx_tout'), role: 'selectAll' });
  return items;
}

/** Montre le menu au clic droit dans `contents` (une page de n'importe quelle fenêtre du logiciel). */
function brancherMenuContextuel(contents, t) {
  const { Menu, clipboard, BrowserWindow } = require('electron');
  contents.on('context-menu', (_e, params) => {
    const modele = modeleMenu(params, t).map(({ action, mot, lien, ...item }) => {
      if (action === 'corriger') return { ...item, click: () => contents.replaceMisspelling(mot) };
      // Electron 45 : writeText rend une promesse.
      if (action === 'copier_lien') return { ...item, click: () => Promise.resolve(clipboard.writeText(lien)).catch(() => {}) };
      return item;
    });
    Menu.buildFromTemplate(modele).popup({ window: BrowserWindow.fromWebContents(contents) || undefined });
  });
}

module.exports = { modeleMenu, brancherMenuContextuel };
