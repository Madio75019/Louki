# Louki

Un chat court sans s'arrêter, et on le pilote uniquement à la voix :

- **un miaou, avec ta voix normale** : il saute (dès que le miaou retombe, ou au bout d'un quart de seconde s'il dure ; l'écho de la pièce ne compte pas) ;
- **voix très grave, tenue** : il s'écrase pour passer dessous ;
- **voix très aiguë, tenue** : il s'étire pour passer entre deux obstacles.

Le chat traverse l'est de Paris, toujours dans cet ordre (puis il recommence) :

1. le parc des Buttes-Chaumont : on y entre par sa grille verte, le premier obstacle (il faut s'étirer entre les battants) ;
2. le quartier Jourdain (plaque de la rue du Jourdain) ;
3. les toits, avec la tour Eiffel qui scintille au loin ;
4. le parc de Belleville ;
5. Ménilmontant ;
6. les toits ;
7. le cimetière du Père-Lachaise (tombes, chapelles, allées pavées) ;
8. le 11e arrondissement (rue Oberkampf) ;
9. les toits.

Le nom de chaque étape s'affiche quand le chat y entre. Une musique accompagne la course : un French cancan composé pour le jeu (accordéon et piano bastringue). Elle reste discrète, s'efface dès qu'on miaule et baisse d'elle-même si le micro l'entend trop ; on peut la couper dans Réglages.

Trois décors alternent : le parc au coucher du soleil (220 m), une rue de Paris à l'heure bleue (260 m), puis les toits la nuit (300 m). Chaque décor a ses obstacles :

| | sauter | s'écraser | s'étirer |
|---|---|---|---|
| Parc | banc, haie, teckel | branche basse, fanions | deux arbres, portillon |
| Rue | flaque, cageots, trottinette | barrière de chantier, guirlande | barrières, poubelles |
| Toits | pigeons, géraniums, fenêtre de toit | linge qui sèche, conduit | cheminées, lucarnes |

Le chat a 7 vies, un poisson doré en rend une, et à partir de 200 m les obstacles arrivent en enchaînements.

- Jouer dans le navigateur : https://madio75019.github.io/Louki/
- Test vocal seul : https://madio75019.github.io/Louki/test-vocal.html
- App Android de test : https://github.com/Madio75019/Louki/releases/latest/download/Louki.apk

## L'app Android

À chaque mise à jour du jeu, GitHub fabrique l'app Android tout seul (onglet *Actions*, fichier `.github/workflows/android.yml`) et la publie dans *Releases*. L'app contient le même jeu que le site, en plein écran, avec le micro autorisé, l'écran toujours allumé et le bouton retour qui met en pause.

Pour la fabriquer soi-même (Node 24, Java 21 et le SDK Android) : `npm install`, `npm run android`, puis `./gradlew assembleDebug` dans le dossier `android`.

## Fichiers

- `index.html` : la page du jeu (menus, vies, jauge de voix).
- `src/jeu.js` : le déroulement du jeu (le chat, la voix, les vies, les menus) ; `npm run jeu` réempaquette tout le dossier `src` dans `jeu.js`.
- `src/decors.js` : les trois décors (ciel, lumières, sols, objets) et le passage de l'un à l'autre.
- `src/obstacles.js` : les obstacles de chaque décor et ce qu'il faut faire pour les passer.
- `src/panneaux.js` : les panneaux (parcs de Paris, plaques de rue, inscription du Père-Lachaise).
- `src/musique.js` : la musique de fond, jouée par le jeu lui-même (cinq morceaux parisiens sont écrits : valse musette, swing manouche, French cancan, valse de Montmartre, guinguette ; `MORCEAU` choisit celui du jeu).
- `src/atlas.js` : la texture des immeubles parisiens (façades, lucarnes, stores).
- `src/outils.js` : petits outils partagés (matériaux, formes).
- `jeu.js` : le même code empaqueté avec three.js, chargé par la page.
- `voix.js` : la détection de la voix (hauteur du son, miaou, voix très grave ou très aiguë, chocs ignorés), partagée par le jeu et le test.
- `test-vocal.html` : le test de la voix.
- `fonts/` : la police Fredoka, intégrée pour que l'app marche sans connexion.
- `capacitor.config.json`, `package.json`, `app/` : la fabrication de l'app Android (réglages, icônes, écran de démarrage).

three.js est distribué sous licence MIT ; sa notice de licence figure à la fin de `jeu.js`. La police Fredoka est sous licence SIL Open Font License (`fonts/LICENSE-OFL.txt`).
