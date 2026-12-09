# Chat vocal

Un chat court dans un parc au coucher du soleil, et on le pilote uniquement à la voix :

- **cri bref** : il saute (banc, haie, hérisson) ;
- **voix très grave, tenue** : il s'écrase (branche basse, guirlande de fanions) ;
- **voix très aiguë, tenue** : il s'étire (deux arbres serrés, portillon).

Le chat a 7 vies, un poisson doré en rend une, et à partir de 200 m les obstacles arrivent en enchaînements.

- Jouer dans le navigateur : https://madio75019.github.io/chat-vocal/
- Test vocal seul : https://madio75019.github.io/chat-vocal/test-vocal.html
- App Android de test : https://github.com/Madio75019/chat-vocal/releases/latest/download/chat-vocal.apk

## L'app Android

À chaque mise à jour du jeu, GitHub fabrique l'app Android tout seul (onglet *Actions*, fichier `.github/workflows/android.yml`) et la publie dans *Releases*. L'app contient le même jeu que le site, en plein écran, avec le micro autorisé, l'écran toujours allumé et le bouton retour qui met en pause.

Pour la fabriquer soi-même (Node 24, Java 21 et le SDK Android) : `npm install`, `npm run android`, puis `./gradlew assembleDebug` dans le dossier `android`.

## Fichiers

- `index.html` : la page du jeu (menus, vies, jauge de voix).
- `src/jeu.js` : le code du jeu (3D avec three.js) ; `npm run jeu` le réempaquette dans `jeu.js`.
- `jeu.js` : le même code empaqueté avec three.js, chargé par la page.
- `voix.js` : la détection de la voix (hauteur du son, cri bref, chocs ignorés), partagée par le jeu et le test.
- `test-vocal.html` : le test de la voix.
- `fonts/` : la police Fredoka, intégrée pour que l'app marche sans connexion.
- `capacitor.config.json`, `package.json`, `app/` : la fabrication de l'app Android (réglages, icônes, écran de démarrage).

three.js est distribué sous licence MIT ; sa notice de licence figure à la fin de `jeu.js`. La police Fredoka est sous licence SIL Open Font License (`fonts/LICENSE-OFL.txt`).
