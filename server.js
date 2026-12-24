// Valley School — serveur local / Replit : API + fichiers statiques (PWA)
const path = require('path');
const express = require('express');
const app = require('./server/app');

const PORT = process.env.PORT || 3000;
app.use(express.static(path.join(__dirname, 'public'), {
  setHeaders(res, p) { if (p.endsWith('sw.js') || p.endsWith('.html')) res.setHeader('Cache-Control', 'no-cache'); },
}));
app.get('*', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
app.listen(PORT, '0.0.0.0', () => console.log(`✅ Valley School en ligne sur http://localhost:${PORT}`));
