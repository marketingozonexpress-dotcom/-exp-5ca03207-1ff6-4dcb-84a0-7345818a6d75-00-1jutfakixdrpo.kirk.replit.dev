# Mettre Valley School en ligne sur Firebase

Tout est automatique via **GitHub Actions** (`.github/workflows/firebase-deploy.yml`). À chaque mise à jour du code :

| Élément | Service Firebase |
|---|---|
| Site web + PWA (`public/`) | **Hosting** → `https://<id-projet>.web.app` |
| API (`server/app.js`) | **Cloud Functions** 2ᵉ gén. (`europe-west1`, fonction `api`) |
| Données + photos / justificatifs / PDF | **Firestore** (collections `vs_*`) |
| Application Android | APK construit et publié sur `https://<id-projet>.web.app/download/ValleySchool.apk` |

Les navigateurs n'accèdent jamais directement à Firestore (`firestore.rules` = tout refusé) : seule l'API,
qui applique les droits parent / enseignant / direction, lit et écrit.

## Configuration (une seule fois, ~10 minutes)

### 1. Créer le projet Firebase
1. https://console.firebase.google.com → **Ajouter un projet**. Choisissez un identifiant **unique**
   (ex. `gslavallee-ecole`). Il donnera l'adresse `https://gslavallee-ecole.web.app`.
2. En bas à gauche : **Passer au forfait Blaze** (obligatoire pour Cloud Functions).
   Pour une école, l'usage reste en général dans le quota gratuit. Créez une **alerte de budget** (ex. 5 €).

### 2. Créer la clé de déploiement
1. https://console.cloud.google.com/iam-admin/serviceaccounts → sélectionnez le projet.
2. **Créer un compte de service** → nom `github-deploy` → rôle **Éditeur** (Basic → Editor) → OK.
3. Cliquez sur le compte → onglet **Clés** → **Ajouter une clé** → **JSON** : un fichier est téléchargé.

### 3. Donner la clé à GitHub
1. Sur GitHub : dépôt → **Settings → Secrets and variables → Actions → New repository secret**.
2. Nom : `FIREBASE_SERVICE_ACCOUNT` · Valeur : **tout le contenu** du fichier JSON → **Add secret**.
3. Onglet **Actions → Déployer sur Firebase → Run workflow**.

Après 5 à 8 minutes, le résumé du workflow affiche l'adresse du site et le lien de l'APK.
Si la toute première exécution échoue sur Cloud Functions (droits encore en cours d'activation chez Google),
relancez-la une fois (**Re-run jobs**).

> 🔒 Ne partagez jamais le fichier JSON (ni par WhatsApp, ni dans un chat) : il donne accès au projet.
> Supprimez-le de votre ordinateur une fois enregistré dans GitHub.

## Premier accès
Au premier appel, l'API crée les données de démonstration :

| Rôle | Identifiant | Mot de passe |
|---|---|---|
| Direction | `admin@gslavallee.com` | `admin123` |
| Enseignant | `k.benali@gslavallee.com` | `prof123` |
| Parent | `pere@demo.ma` / `mere@demo.ma` | `parent123` |

➡️ Changez immédiatement le mot de passe de la direction (*Mon profil*). Avant d'ouvrir aux familles, supprimez
les collections `vs_*` dans la console Firestore pour repartir d'une base propre (un nouvel admin démo sera recréé :
changez son mot de passe).

## Application Android
- Téléchargement : `https://<id-projet>.web.app/download/ValleySchool.apk` (lien aussi affiché sur la page de
  connexion depuis un téléphone Android).
- L'APK est reconstruit à chaque déploiement. Pour pouvoir mettre à jour sans désinstaller, ajoutez une clé de
  signature fixe : secrets `ANDROID_KEYSTORE_B64` (fichier `.jks` encodé en base64) et `ANDROID_KEYSTORE_PASS`.

## Déployer sans GitHub (optionnel)
```bash
npm install
npx firebase-tools login --no-localhost
npx firebase-tools firestore:databases:create "(default)" --location=eur3 --project <id-projet>
npx firebase-tools deploy --only hosting,functions,firestore --project <id-projet>
```

## Tester en local avec les émulateurs
```bash
npm run firebase:emulators       # http://127.0.0.1:5000 (Java 25+ requis)
```

## Notes techniques
- La fonction tourne avec `maxInstances: 1` : les données sont en mémoire et chaque modification est écrite
  dans Firestore **avant** la réponse. Une instance gère largement une école (80 requêtes simultanées).
- Après une période d'inactivité, le premier chargement prend 2 à 4 s. Pour l'éviter : `minInstances: 1`
  dans `functions.js` (quelques euros par mois).
- Les fichiers envoyés sont stockés dans Firestore (`vs_files`, morceaux de 900 Ko) et mis en cache par le CDN.
- Le mode local (`npm start`, Replit) continue de fonctionner avec `data/db.json`.
