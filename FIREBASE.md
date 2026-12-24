# Mettre Valley School en ligne sur Firebase

| Élément | Service Firebase |
|---|---|
| Site web + PWA (`public/`) | **Firebase Hosting** → `https://<projet>.web.app` |
| API (`server/app.js`) | **Cloud Functions** (2ᵉ gén., `europe-west1`, fonction `api`) |
| Données (élèves, parents, absences, devoirs…) | **Cloud Firestore** (collections `vs_*`) |
| Photos, justificatifs, pièces jointes | **Cloud Storage** (dossier `uploads/`) |

Les navigateurs n'accèdent jamais directement à Firestore ou Storage (`firestore.rules` / `storage.rules` = tout refusé) :
seule l'API, qui applique les droits parent / enseignant / direction, lit et écrit.

## 1. Créer le projet (une seule fois)
1. https://console.firebase.google.com → **Ajouter un projet** (choisissez un identifiant unique, ex. `gslavallee-ecole`).
2. Passer au forfait **Blaze** (paiement à l'usage, obligatoire pour Cloud Functions et Storage).
   Pour une école, l'usage reste en général dans le quota gratuit. Conseil : définissez une **alerte de budget** (ex. 5 €).
3. **Firestore Database** → Créer une base → mode production → région `eur3 (europe)` ou `europe-west1`.
4. **Storage** → Commencer → même région.
5. Mettez l'identifiant du projet dans `.firebaserc` (à la place de `VOTRE-ID-PROJET-FIREBASE`).

## 2. Déployer
**Option A — depuis Replit ou un ordinateur**
```bash
npm install
npx firebase-tools login          # sur Replit : npx firebase-tools login --no-localhost
npm run firebase:deploy
```

**Option B — automatiquement depuis GitHub**
Ajoutez le secret `FIREBASE_SERVICE_ACCOUNT` (clé JSON du compte de service) dans
*GitHub → Settings → Secrets and variables → Actions*, puis lancez le workflow **Déployer sur Firebase**
(onglet *Actions*). Il se relance à chaque push sur `main`.
Dans Google Cloud → IAM, donnez à ce compte de service les rôles : *Firebase Admin*, *Cloud Functions Admin*,
*Service Account User*, *Artifact Registry Administrator* et *Cloud Build Editor*.

Au premier appel, l'API crée les **données de démonstration** (comptes `admin@gslavallee.com` / `admin123`, etc.).
➡️ Connectez-vous tout de suite en direction et changez le mot de passe. Pour repartir d'une base vide de
démonstration, supprimez les collections `vs_*` dans la console Firestore avant l'ouverture aux familles.

## 3. Application Android
Dans `mobile/android-apk/assets/server.txt`, mettez `https://<projet>.web.app`, puis `mobile/android-apk/build-apk.sh`.
(L'adresse peut aussi être changée dans l'app : *Mon profil → Adresse du serveur*.)

## Tester en local avec les émulateurs Firebase
```bash
npm run firebase:emulators       # http://127.0.0.1:5000 (nécessite Java 25+)
```

## Notes techniques
- La fonction tourne avec `maxInstances: 1` : les données sont gardées en mémoire et chaque modification est écrite
  dans Firestore **avant** la réponse. Une instance gère largement une école (80 requêtes simultanées).
- Le 1ᵉʳ chargement après une période d'inactivité prend 2 à 4 s (démarrage à froid). Pour l'éviter :
  `minInstances: 1` dans `functions.js` (quelques euros par mois).
- Le mode local (`npm start`, Replit) continue de fonctionner avec `data/db.json`.
