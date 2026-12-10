// Copie les fichiers du jeu dans www/, le dossier que l'app Android embarque.
// La page « Test vocal » reste sur le site : l'app ne garde que le jeu.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const racine = new URL('../', import.meta.url);
const www = new URL('www/', racine);
rmSync(www, { recursive: true, force: true });
mkdirSync(www);
for (const f of ['voix.js', 'capteur.js', 'jeu.js']) cpSync(new URL(f, racine), new URL(f, www));
cpSync(new URL('fonts/', racine), new URL('fonts/', www), { recursive: true });
cpSync(new URL('icones/', racine), new URL('icones/', www), { recursive: true });
cpSync(new URL('manifest.webmanifest', racine), new URL('manifest.webmanifest', www));

const lien = '<a href="test-vocal.html">Test vocal</a>';
const html = readFileSync(new URL('index.html', racine), 'utf8');
if (!html.includes(lien)) throw new Error('index.html : lien « Test vocal » introuvable');
writeFileSync(new URL('index.html', www), html.replace(lien, ''));
console.log('www/ prêt');
