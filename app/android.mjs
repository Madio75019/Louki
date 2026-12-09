// Règle le projet Android que Capacitor vient de créer (dossier android/) :
// micro autorisé, écran en portrait et toujours allumé, plein écran, bouton retour = pause,
// icône, écran de démarrage, numéro de version. Se lance après « npx cap add android ».
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const conf = JSON.parse(readFileSync('capacitor.config.json', 'utf8'));
const main = 'android/app/src/main', res = join(main, 'res');
const FOND = '#1F1830'; // la couleur de fond du jeu

// Remplace un morceau de texte et s'arrête net s'il n'est pas trouvé (le modèle de Capacitor a changé)
function edit(file, pairs) {
  let s = readFileSync(file, 'utf8');
  for (const [a, b] of pairs) {
    if (!s.includes(a)) throw new Error(`${file} : « ${a} » introuvable`);
    s = s.replace(a, b);
  }
  writeFileSync(file, s);
}

// 1. Manifeste : micro, portrait
edit(join(main, 'AndroidManifest.xml'), [
  ['android:name=".MainActivity"', 'android:name=".MainActivity"\n            android:screenOrientation="portrait"'],
  ['<uses-permission android:name="android.permission.INTERNET" />', `<uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.RECORD_AUDIO" />
    <uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />
    <uses-feature android:name="android.hardware.microphone" android:required="true" />`],
]);

// 2. Activité : plein écran, écran allumé, bouton retour envoyé au jeu
const dir = join(main, 'java', ...conf.appId.split('.'));
if (!existsSync(join(dir, 'MainActivity.java'))) throw new Error(`MainActivity.java introuvable dans ${dir}`);
writeFileSync(join(dir, 'MainActivity.java'), `package ${conf.appId};

import android.os.Bundle;
import android.view.WindowManager;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // L'écran reste allumé tant que le jeu est ouvert
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        pleinEcran();
        // Bouton retour : le jeu décide (pause, retour au menu) ; sinon, comportement normal
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (bridge == null || bridge.getWebView() == null) {
                    retourNormal();
                    return;
                }
                bridge.getWebView().evaluateJavascript("(window.__retour && window.__retour()) === true", value -> {
                    if (!"true".equals(value)) retourNormal();
                });
            }

            private void retourNormal() {
                setEnabled(false);
                getOnBackPressedDispatcher().onBackPressed();
                setEnabled(true);
            }
        });
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) pleinEcran();
    }

    // Cache les barres du téléphone ; un glissement du bord les montre un instant
    private void pleinEcran() {
        WindowInsetsControllerCompat barres = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        barres.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        barres.hide(WindowInsetsCompat.Type.systemBars());
    }
}
`);

// 3. Icône : calques de l'icône adaptative (fond, chat, version monochrome) et anciennes icônes
const icones = 'app/icones';
let n = 0;
for (const f of readdirSync(icones)) {
  const m = f.match(/^(\w+)\.(m|h|xh|xxh|xxxh)dpi\.png$/);
  if (!m) continue;
  const d = join(res, `mipmap-${m[2]}dpi`);
  mkdirSync(d, { recursive: true });
  copyFileSync(join(icones, f), join(d, `${m[1]}.png`));
  n++;
}
if (n < 25) throw new Error(`Icônes : ${n} fichiers trouvés, 25 attendus`);
const adaptive = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@mipmap/fond_icone" />
    <foreground android:drawable="@mipmap/chat_icone" />
    <monochrome android:drawable="@mipmap/chat_icone_mono" />
</adaptive-icon>
`;
for (const f of ['ic_launcher.xml', 'ic_launcher_round.xml']) writeFileSync(join(res, 'mipmap-anydpi-v26', f), adaptive);

// 4. Écran de démarrage : fond du jeu et chat (Android 12 et plus : écran système ; avant : ce dessin)
for (const d of readdirSync(res)) if (d.startsWith('drawable')) rmSync(join(res, d, 'splash.png'), { force: true });
writeFileSync(join(res, 'drawable', 'splash.xml'), `<?xml version="1.0" encoding="utf-8"?>
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
    <item android:drawable="@color/fond_jeu" />
    <item android:drawable="@mipmap/chat_icone" android:gravity="center" android:width="200dp" android:height="200dp" />
</layer-list>
`);
writeFileSync(join(res, 'values', 'couleurs.xml'), `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="fond_jeu">${FOND}</color>
</resources>
`);
edit(join(res, 'values', 'styles.xml'), [
  ['<item name="android:background">@null</item>', '<item name="android:background">@null</item>\n        <item name="android:windowBackground">@color/fond_jeu</item>'],
  ['<item name="android:background">@drawable/splash</item>', `<item name="android:background">@drawable/splash</item>
        <item name="windowSplashScreenBackground">@color/fond_jeu</item>
        <item name="windowSplashScreenAnimatedIcon">@mipmap/chat_icone</item>
        <item name="postSplashScreenTheme">@style/AppTheme.NoActionBar</item>`],
]);

// 5. Numéro de version : un de plus à chaque fabrication (sinon le téléphone refuse la mise à jour)
const v = Number(process.env.VERSION_CODE || 1);
edit('android/app/build.gradle', [
  ['versionCode 1', `versionCode ${v}`],
  ['versionName "1.0"', `versionName "0.1.${v}"`],
]);
console.log(`Projet Android réglé (${conf.appId}, version 0.1.${v})`);
