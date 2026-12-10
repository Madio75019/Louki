# Chat vocal

Un chat court sans s'arrêter, et on le pilote uniquement à la voix :

- **un miaou, avec ta voix normale** : il saute (dès que le miaou retombe, ou au bout d'un quart de seconde s'il dure ; l'écho de la pièce ne compte pas) ;
- **voix très grave, tenue** : il s'écrase pour passer dessous ;
- **voix très aiguë, tenue** : il s'étire pour passer entre deux obstacles.

La course traverse trois décors, puis recommence : le parc au coucher du soleil (220 m), une rue de Paris à l'heure bleue (260 m), puis les toits la nuit (300 m). Chaque décor a ses obstacles :

| | sauter | s'écraser | s'étirer |
|---|---|---|---|
| Parc | banc, haie, hérisson | branche basse, fanions | deux arbres, portillon |
| Rue | flaque, cageots, trottinette | barrière de chantier, guirlande | barrières, poubelles |
| Toits | pigeons, géraniums, fenêtre de toit | linge qui sèche, conduit | cheminées, lucarnes |

Le chat a 7 vies, un poisson doré en rend une, et à partir de 200 m les obstacles arrivent en enchaînements.

- Jouer dans le navigateur : https://madio75019.github.io/chat-vocal/
- Test vocal seul : https://madio75019.github.io/chat-vocal/test-vocal.html
- App Android de test : https://github.com/Madio75019/chat-vocal/releases/latest/download/chat-vocal.apk

## L'app Android

À chaque mise à jour du jeu, GitHub fabrique l'app Android tout seul (onglet *Actions*, fichier `.github/workflows/android.yml`) et la publie dans *Releases*. L'app contient le même jeu que le site, en plein écran, avec le micro autorisé, l'écran toujours allumé et le bouton retour qui met en pause.

Pour la fabriquer soi-même (Node 24, Java 21 et le SDK Android) : `npm install`, `npm run android`, puis `./gradlew assembleDebug` dans le dossier `android`.

## Fichiers

- `index.html` : la page du jeu (menus, vies, jauge de voix).
- `src/jeu.js` : le déroulement du jeu (le chat, la voix, les vies, les menus) ; `npm run jeu` réempaquette tout le dossier `src` dans `jeu.js`.
- `src/decors.js` : les trois décors (ciel, lumières, sols, objets) et le passage de l'un à l'autre.
- `src/obstacles.js` : les obstacles de chaque décor et ce qu'il faut faire pour les passer.
- `src/atlas.js` : la texture des immeubles parisiens (façades, lucarnes, stores).
- `src/outils.js` : petits outils partagés (matériaux, formes).
- `jeu.js` : le même code empaqueté avec three.js, chargé par la page.
- `voix.js` : la détection de la voix (hauteur du son, miaou, voix très grave ou très aiguë, chocs ignorés), partagée par le jeu et le test.
- `test-vocal.html` : le test de la voix.
- `fonts/` : la police Fredoka, intégrée pour que l'app marche sans connexion.
- `capacitor.config.json`, `package.json`, `app/` : la fabrication de l'app Android (réglages, icônes, écran de démarrage).

three.js est distribué sous licence MIT ; sa notice de licence figure à la fin de `jeu.js`. La police Fredoka est sous licence SIL Open Font License (`fonts/LICENSE-OFL.txt`).
