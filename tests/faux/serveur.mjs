// Le serveur entier, sur les fausses IA de tests/faux/ia.mjs (aucune vraie IA, aucun compte) : pour voir l'écran
// travailler dans un navigateur sans écran. Chaque compte répond « Bien reçu. ».
//   DEVWORKSHOP_CONFIG=… DEVWORKSHOP_ROOT=… DEVWORKSHOP_PORT=… node tests/faux/serveur.mjs
import { register } from 'node:module';

register('./crochet.mjs', import.meta.url);
const faux = await import('./ia.mjs');
for (const c of faux.COMPTES) faux.comportements[c.id] = faux.repondre('Bien reçu.');
// DEVWORKSHOP_FAUX_ECRIRE : une demande qui contient « modifie » fait écrire un fichier dans le dossier de la
// discussion avant de répondre (essais de la vérification en fin de tour).
if (process.env.DEVWORKSHOP_FAUX_ECRIRE) {
  const { writeFileSync } = await import('node:fs');
  const { join } = await import('node:path');
  for (const c of faux.COMPTES) {
    faux.comportements[c.id] = (texte, recevoir, opts) => {
      if (/modifie/i.test(texte) && opts?.dossier) writeFileSync(join(opts.dossier, 'modifie-par-ia.txt'), String(Date.now()));
      faux.repondre('Bien reçu.')(texte, recevoir);
    };
  }
}
faux.faux.echoUtilisateur = true;
await import('../../serveur/index.mjs');
