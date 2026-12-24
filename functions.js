// Valley School — point d'entrée Firebase Cloud Functions (2e génération)
// L'API est servie par la fonction "api" ; Firebase Hosting y redirige /api/** et /uploads/**.
const { onRequest } = require('firebase-functions/v2/https');
const { setGlobalOptions } = require('firebase-functions/v2');

setGlobalOptions({ region: 'europe-west1' });

exports.api = onRequest({
  maxInstances: 1,      // une seule instance : les données restent cohérentes en mémoire
  concurrency: 80,
  memory: '512MiB',
  timeoutSeconds: 60,
  minInstances: 0,      // mettre 1 pour supprimer le temps de démarrage à froid (payant)
}, require('./server/app'));
