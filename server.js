// Valley School — serveur statique (Replit / local). Toutes les données sont dans Firebase.
const path = require('path');
const express = require('express');

const app = express();
const PORT = process.env.PORT || 3000;
app.use(express.static(path.join(__dirname, 'public'), {
  setHeaders(res, p) { if (/\.(html|js|css)$/.test(p) || p.endsWith('sw.js')) res.setHeader('Cache-Control', 'no-cache'); },
}));
app.get('*', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
app.listen(PORT, '0.0.0.0', () => console.log(`✅ Valley School : http://localhost:${PORT}`));
