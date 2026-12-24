# Valley School — Plateforme École & Familles

Plateforme du **Groupe Scolaire La Vallée (Valley School)** — Maternelle · Primaire · Collège · Lycée.
Elle sert aux **inscriptions**, au **partage des activités**, au **suivi des absences** et aux **devoirs**,
avec un **profil complet pour le père et pour la mère** de chaque élève.

- 🌐 **Web**, responsive (ordinateur, tablette, mobile)
- 📱 **Installable sur Android & iPhone** (PWA), avec possibilité de publier sur Play Store / App Store via Capacitor (`mobile/`)
- 🇫🇷 / 🇲🇦 **Français et arabe** (mise en page RTL automatique)
- 🎨 Charte Valley School : bleu nuit `#00264A`, orange `#DB793C`, logotype Marcellus
- ✨ Préchargeur avec le logo animé (tracé du cadre, apparition du logo, reflet, lettres du logotype)

## Mise en ligne sur Firebase

Hosting + Cloud Functions + Firestore, déploiement automatique par GitHub Actions : voir **[FIREBASE.md](FIREBASE.md)** (`npm run firebase:deploy`).

## Démarrer en local

```bash
npm install
npm start          # http://localhost:3000
```

Sur **Replit** : cliquez sur **Run** (`.replit` est déjà configuré). Pour la mise en ligne : **Deploy**.

Au premier lancement, des données de démonstration sont créées. Pour les réinitialiser : `npm run reset-demo`.

| Rôle | Identifiant | Mot de passe |
|---|---|---|
| Direction / Admin | `admin@gslavallee.com` | `admin123` |
| Enseignant | `k.benali@gslavallee.com` | `prof123` |
| Parent (père) | `pere@demo.ma` | `parent123` |
| Parent (mère) | `mere@demo.ma` | `parent123` |

> ⚠️ Avant la mise en production : changez ces mots de passe (ou lancez `npm run reset-demo` puis supprimez les comptes de démonstration), et définissez la variable d'environnement `SESSION_SECRET`.

## Fonctionnalités

### Parents (père et mère, chacun son compte)
- Tableau de bord par enfant (sélecteur si plusieurs enfants) : devoirs à faire, absences, retards, absences non justifiées
- **Fiche de l'enfant** avec les **profils du père et de la mère** (profession, employeur, téléphones, e-mail, adresse) et l'équipe pédagogique
- **Devoirs** : à faire, terminés, passés, avec pièces jointes ; l'enfant peut cocher « fait »
- **Absences** : historique, **justification en ligne** (motif + photo du certificat)
- **Activités** : fil d'actualités avec photos, j'aime, commentaires, événements
- Notifications à chaque nouveau devoir, absence, retard ou publication
- Modification de son profil pro, photo, mot de passe, langue

### Enseignants
- **Appel** en quelques touches (Présent / Absent / Retard, par demi-journée ou séance) → les parents sont notifiés
- Publication des **devoirs** par classe (consignes, date de remise, PDF/photos)
- Publication d'**activités** avec photos pour leurs classes
- Liste des élèves par classe avec contacts des parents et alertes santé (allergies)

### Direction
- Statistiques : élèves, demandes d'inscription, absents du jour, absences et retards sur 14 jours, élèves par cycle
- **Inscriptions en ligne** : formulaire public en 4 étapes (élève → père → mère → validation) sur `/#/register`.
  La direction valide, choisit la classe, et les **comptes parents sont créés automatiquement**. Les identifiants peuvent être envoyés par **WhatsApp** en un clic.
- Gestion des élèves (fiche complète, photo, santé, cantine, transport, code Massar) et des deux profils parents.
  Les frères et sœurs partagent automatiquement les mêmes comptes parents (même e-mail ou téléphone).
- Gestion des classes, des enseignants (matières, classes), des comptes parents (réinitialisation des accès)
- Validation ou refus des justificatifs d'absence
- Annonces épinglées pour toute l'école

## Applications Android & iOS

**APK Android prêt à installer : `mobile/ValleySchool-v1.2.apk`.** C'est une application native (WebView) qui ouvre la plateforme,
avec écran de démarrage au logo, envoi de photos/PDF, liens WhatsApp/téléphone, bouton retour et page hors ligne.
L'adresse du serveur se règle dans `mobile/android-apk/assets/server.txt` avant compilation, ou dans l'app
(*Mon profil → Adresse du serveur*, ou page hors ligne → ⚙️). Recompiler : `mobile/android-apk/build-apk.sh`.

**Option 1 — PWA (immédiat, gratuit).** Ouvrez le site sur le téléphone :
- Android (Chrome) : bouton « Installer l'application » dans *Mon profil*, ou menu ⋮ → *Installer l'application*
- iPhone (Safari) : *Partager* → *Sur l'écran d'accueil*

**Option 2 — Play Store & App Store (Capacitor).** Le dossier `mobile/` contient la configuration :

```bash
cd mobile
# 1. Dans capacitor.config.json, remplacez server.url par l'adresse publique du site
npm install
npm run assets     # génère icônes & écran de démarrage depuis mobile/assets
npm run android    # ouvre Android Studio → Build > Generate Signed Bundle
npm run ios        # (sur Mac) ouvre Xcode → Product > Archive
```

## Architecture

```
server.js            serveur local / Replit (API + fichiers statiques)
functions.js         point d'entrée Firebase Cloud Functions
server/app.js        API REST (Express)
server/db.js         stockage : data/db.json en local, Firestore sur Firebase
firebase.json        Hosting, Functions, règles Firestore / Storage
server/auth.js       mots de passe (scrypt) et jetons de session signés (HMAC)
server/seed.js       données de démonstration
public/index.html    coque de l'app + préchargeur animé
public/css/app.css   charte graphique
public/js/           application (modules ES, sans étape de build)
public/sw.js         service worker (installation + hors ligne)
mobile/              configuration Capacitor (Android / iOS)
```

Les fichiers envoyés (photos, justificatifs, pièces jointes) sont stockés dans `public/uploads/`.

### Pistes pour la suite
- Notifications push natives (Web Push / Firebase) en plus des notifications dans l'application
- Notes & bulletins, emploi du temps, paiement des frais de scolarité, messagerie parents ↔ enseignants
- Base PostgreSQL et stockage des fichiers sur S3 pour un usage à grande échelle
