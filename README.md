# Chat vocal

Un chat court dans un parc au coucher du soleil, et on le pilote uniquement à la voix :

- **cri bref** : il saute (banc, haie, hérisson) ;
- **voix très grave, tenue** : il s'écrase (branche basse, guirlande de fanions) ;
- **voix très aiguë, tenue** : il s'étire (deux arbres serrés, portillon).

Le chat a 7 vies, un poisson doré en rend une, et à partir de 200 m les obstacles arrivent en enchaînements.

- Jouer : https://madio75019.github.io/chat-vocal/
- Test vocal seul : https://madio75019.github.io/chat-vocal/test-vocal.html

## Fichiers

- `index.html` : la page du jeu (menus, vies, jauge de voix).
- `src/jeu.js` : le code du jeu (3D avec three.js).
- `jeu.js` : le même code empaqueté avec three.js, chargé par la page.
- `voix.js` : la détection de la voix (hauteur du son, cri bref, chocs ignorés), partagée par le jeu et le test.
- `test-vocal.html` : le test de la voix.

three.js est distribué sous licence MIT ; sa notice de licence figure à la fin de `jeu.js`.
