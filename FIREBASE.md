# Mettre Valley School en ligne avec Firebase — depuis un téléphone

La plateforme fonctionne **100 % sur Firebase** : comptes = *Firebase Authentication*, données = *Cloud Firestore*,
sécurité = `firestore.rules`. **Aucun serveur**, forfait **gratuit Spark**, **aucune carte bancaire**.
Le site est publié gratuitement par **GitHub Pages**.

## 1. Créer le projet Firebase (≈ 5 min, dans Chrome sur le téléphone)
1. Ouvrir **console.firebase.google.com** → **Créer un projet** → nom : `Valley School` → (Analytics : désactiver) → Créer.
2. Menu **Créer → Authentication** → **Commencer** → onglet *Sign-in method* → **Adresse e-mail/Mot de passe** → Activer → Enregistrer.
3. Toujours dans Authentication → onglet **Paramètres → Domaines autorisés** → **Ajouter un domaine** :
   `marketingozonexpress-dotcom.github.io`
4. Menu **Créer → Firestore Database** → **Créer une base de données** → emplacement `eur3 (Europe)` → **mode production** → Créer.
5. Onglet **Règles** → effacer tout → coller le contenu du fichier [`firestore.rules`](firestore.rules) → **Publier**.
6. ⚙️ **Paramètres du projet** → en bas *Vos applications* → icône **`</>` (Web)** → nom `Valley School` → Enregistrer.
   Copier le bloc **`firebaseConfig`** (apiKey, authDomain, projectId…).
   👉 Ces valeurs ne sont **pas secrètes** (elles sont visibles dans toute application web) : on peut les envoyer à Claude
   ou les coller dans [`public/firebase-config.js`](public/firebase-config.js).

## 2. Publier le site (GitHub Pages, gratuit)
GitHub → ce dépôt → **Settings → Pages → Source : GitHub Actions**. Chaque modification publie automatiquement le site :

**https://marketingozonexpress-dotcom.github.io/-exp-5ca03207-1ff6-4dcb-84a0-7345818a6d75-00-1jutfakixdrpo.kirk.replit.dev/**

## 3. Première ouverture
1. Ouvrir l'adresse → écran **« Créer le compte de la direction »** → e-mail + mot de passe de l'administrateur.
2. Sur le tableau de bord : **« Charger les données de démonstration »** (facultatif) pour tester avec des familles fictives,
   ou commencer directement : Classes → Enseignants → Élèves (avec fiches père & mère).
3. Les parents s'inscrivent via **« Inscrire mon enfant »** ; la direction valide et reçoit les identifiants à transmettre
   (bouton WhatsApp). Un parent se connecte avec **son téléphone ou son e-mail**.

Comptes de démonstration (après chargement) : enseignants `k.benali@gslavallee.com` / `prof123`,
parents `pere@demo.ma` ou `0611000001` / `parent123`, `mere@demo.ma` ou `0611000002` / `parent123`.

## Application Android
`mobile/ValleySchool-latest.apk` (aussi téléchargeable depuis l'écran de connexion du site) ouvre directement l'adresse ci-dessus.

## Limites du forfait gratuit (largement suffisantes pour une école)
50 000 lectures / 20 000 écritures par jour, 1 Go de données. Les photos sont compressées (≈ 150 Ko) et stockées dans Firestore.

## (Facultatif) Firebase Hosting au lieu de GitHub Pages
Secret GitHub `FIREBASE_SERVICE_ACCOUNT` (clé JSON d'un compte de service rôle *Éditeur*) → le workflow
« Déployer sur Firebase Hosting » publie le site sur `https://<projet>.web.app` et les règles Firestore.
⚠️ Ne jamais envoyer cette clé JSON dans une conversation.
