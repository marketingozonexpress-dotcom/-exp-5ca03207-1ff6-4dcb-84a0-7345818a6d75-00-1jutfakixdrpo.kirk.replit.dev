# Valley School — Plateforme École & Familles

Plateforme du **Groupe Scolaire La Vallée (Valley School)** — Maternelle · Primaire · Collège · Lycée.
Elle sert aux **inscriptions**, au **partage des activités**, au **suivi des absences** et aux **devoirs**,
avec un **profil complet pour le père et pour la mère** de chaque élève.

- 🌐 **Web**, responsive (ordinateur, tablette, mobile)
- 📱 **Installable sur Android & iPhone** (PWA), avec possibilité de publier sur Play Store / App Store via Capacitor (`mobile/`)
- 🇫🇷 / 🇲🇦 **Français et arabe** (mise en page RTL automatique)
- 🎨 Charte Valley School : bleu nuit `#00264A`, orange `#DB793C`, logotype Marcellus
- ✨ Préchargeur avec le logo animé (tracé du cadre, apparition du logo, reflet, lettres du logotype)

## Architecture (v2 — 100 % Firebase, sans serveur)
- **Firebase Authentication** : connexion e-mail ou téléphone (parents), mot de passe oublié par e-mail.
- **Cloud Firestore** : toutes les données ; **`firestore.rules`** applique les rôles (direction / enseignant / parent) :
  un parent ne voit que ses enfants, un enseignant n'écrit que dans ses classes.
- **Interface** : SPA vanilla (`public/`), PWA installable, FR / AR (RTL). `public/js/backend.js` contient toute la logique métier.
- **Hébergement** : GitHub Pages (workflow `pages.yml`) ou Firebase Hosting (facultatif). `npm start` sert le site en local / Replit.
- **Android** : `mobile/ValleySchool-latest.apk` (WebView natif, v2.0).

👉 Mise en route pas à pas : **[FIREBASE.md](FIREBASE.md)**

## Fonctionnalités
- Inscription en ligne (élève + père + mère), validation par la direction avec création automatique des comptes parents.
- Profil pro pour le père et la mère (métier, employeur, contacts), fiche élève complète (santé, urgence, cantine, transport).
- Fil d'activités (photos, annonces, événements, j'aime, commentaires) par école ou par classe.
- Appel numérique (présent / absent / retard), notifications aux parents, justificatifs et validation.
- Devoirs avec pièces jointes, suivi « fait » par les parents.
- Tableau de bord direction (statistiques, absences 14 jours, élèves par cycle).

## Tests réalisés
Émulateurs Firebase (Auth + Firestore + Hosting) : parcours complets direction / enseignant / parent / inscription publique,
et 22 tests d'attaque des règles de sécurité (tous bloqués).
