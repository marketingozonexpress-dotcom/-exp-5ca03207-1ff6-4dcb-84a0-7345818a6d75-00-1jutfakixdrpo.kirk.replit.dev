// Données de démonstration (créées automatiquement au premier lancement).
// Réinitialiser : npm run reset-demo
const db = require('./db');
const { hashPassword } = require('./auth');

const day = (offset) => new Date(Date.now() + 3600e3 + offset * 864e5).toISOString().slice(0, 10);
const ago = (hours) => new Date(Date.now() - hours * 3600e3).toISOString();

function seed() {
  db.reset();
  const U = (o, pw) => db.insert('users', { ...o, email: (o.email || '').toLowerCase(), passwordHash: hashPassword(pw) });

  const admin = U({ role: 'admin', firstName: 'Direction', lastName: 'Valley School', email: 'admin@gslavallee.com', phone: '0522694342', profession: 'Administration' }, 'admin123');

  const tBenali = U({ role: 'teacher', firstName: 'Karim', lastName: 'Benali', email: 'k.benali@gslavallee.com', phone: '0600000101', subjects: ['Mathématiques', 'Sciences'] }, 'prof123');
  const tIdrissi = U({ role: 'teacher', firstName: 'Salma', lastName: 'Idrissi', email: 's.idrissi@gslavallee.com', phone: '0600000102', subjects: ['Français'] }, 'prof123');
  const tTazi = U({ role: 'teacher', firstName: 'Youssef', lastName: 'Tazi', email: 'y.tazi@gslavallee.com', phone: '0600000103', subjects: ['Arabe', 'Éducation islamique'] }, 'prof123');
  const tAmrani = U({ role: 'teacher', firstName: 'Nadia', lastName: 'Amrani', email: 'n.amrani@gslavallee.com', phone: '0600000104', subjects: ['Éveil', 'Anglais'] }, 'prof123');

  const C = (o) => db.insert('classes', o);
  const cGS = C({ name: 'GS — Grande Section', level: 'Maternelle', room: 'M2', order: 1, teacherIds: [tAmrani.id] });
  const c3AP = C({ name: '3AP-A', level: 'Primaire', room: 'P5', order: 2, teacherIds: [tIdrissi.id, tTazi.id, tBenali.id] });
  const c6AP = C({ name: '6AP-A', level: 'Primaire', room: 'P9', order: 3, teacherIds: [tBenali.id, tIdrissi.id] });
  const c1AC = C({ name: '1AC-A', level: 'Collège', room: 'C3', order: 4, teacherIds: [tBenali.id, tTazi.id] });
  const cTC = C({ name: 'Tronc Commun Sciences', level: 'Lycée', room: 'L1', order: 5, teacherIds: [tBenali.id] });

  const P = (o) => U({ role: 'parent', ...o }, 'parent123');
  // Famille Alami (2 enfants) — compte démo principal
  const fAlami = P({ relation: 'father', firstName: 'Hicham', lastName: 'Alami', email: 'pere@demo.ma', phone: '0611000001', profession: 'Ingénieur informatique', employer: 'OCP Group', workPhone: '0522000001', address: 'Rés. Al Wifaq, Bd Oqba', city: 'Casablanca' });
  const mAlami = P({ relation: 'mother', firstName: 'Imane', lastName: 'Alami', email: 'mere@demo.ma', phone: '0611000002', profession: 'Médecin pédiatre', employer: 'Clinique Al Hayat', workPhone: '0522000002', address: 'Rés. Al Wifaq, Bd Oqba', city: 'Casablanca' });
  const fBennani = P({ relation: 'father', firstName: 'Omar', lastName: 'Bennani', email: 'o.bennani@demo.ma', phone: '0611000003', profession: 'Commerçant', employer: 'Indépendant', city: 'Casablanca' });
  const mBennani = P({ relation: 'mother', firstName: 'Sara', lastName: 'Bennani', email: 's.bennani@demo.ma', phone: '0611000004', profession: 'Enseignante', employer: 'Lycée Ibn Toumert', city: 'Casablanca' });
  const fChraibi = P({ relation: 'father', firstName: 'Mehdi', lastName: 'Chraibi', email: 'm.chraibi@demo.ma', phone: '0611000005', profession: 'Architecte', employer: 'Atelier Chraibi', city: 'Casablanca' });
  const mChraibi = P({ relation: 'mother', firstName: 'Leila', lastName: 'Chraibi', email: 'l.chraibi@demo.ma', phone: '0611000006', profession: 'Pharmacienne', employer: 'Pharmacie Al Amal', city: 'Casablanca' });

  const S = (o) => db.insert('students', { status: 'active', canteen: true, transport: false, ...o });
  const adam = S({ firstName: 'Adam', lastName: 'Alami', gender: 'M', birthDate: '2018-04-12', birthPlace: 'Casablanca', massar: 'J130045871', classId: c3AP.id, fatherId: fAlami.id, motherId: mAlami.id, allergies: 'Arachides', emergencyName: 'Fatima Alami (grand-mère)', emergencyPhone: '0611000009', transport: true });
  const lina = S({ firstName: 'Lina', lastName: 'Alami', gender: 'F', birthDate: '2021-09-03', birthPlace: 'Casablanca', classId: cGS.id, fatherId: fAlami.id, motherId: mAlami.id });
  const others = [
    ['Rayan', 'Bennani', 'M', '2018-01-20', c3AP.id, fBennani, mBennani],
    ['Yasmine', 'Bennani', 'F', '2013-06-30', c1AC.id, fBennani, mBennani],
    ['Ilyas', 'Chraibi', 'M', '2015-11-02', c6AP.id, fChraibi, mChraibi],
  ].map(([fn, ln, g, bd, cid, f, m]) => S({ firstName: fn, lastName: ln, gender: g, birthDate: bd, classId: cid, fatherId: f.id, motherId: m.id }));

  // Autres élèves (parents génériques)
  const names = [
    ['Aya', 'Berrada', 'F'], ['Hamza', 'El Fassi', 'M'], ['Malak', 'Ouazzani', 'F'], ['Anas', 'Lahlou', 'M'], ['Nour', 'Sqalli', 'F'],
    ['Zakaria', 'Kettani', 'M'], ['Hiba', 'Benjelloun', 'F'], ['Othmane', 'Filali', 'M'], ['Rim', 'Naciri', 'F'], ['Ali', 'Belkadi', 'M'],
    ['Salma', 'Tahiri', 'F'], ['Ismail', 'Mernissi', 'M'], ['Inès', 'Cherkaoui', 'F'], ['Yahya', 'Guessous', 'M'], ['Kenza', 'Squalli', 'F'],
  ];
  const cls = [cGS, c3AP, c3AP, c6AP, c6AP, c1AC, c1AC, cTC, cTC, c3AP, cGS, c6AP, c1AC, cTC, c3AP];
  const years = { Maternelle: 2021, Primaire: 2017, Collège: 2013, Lycée: 2010 };
  names.forEach(([fn, ln, g], i) => {
    const f = P({ relation: 'father', firstName: ['Rachid', 'Amine', 'Khalid', 'Said', 'Nabil'][i % 5], lastName: ln, email: `pere.${ln.toLowerCase().replace(/\s/g, '')}@demo.ma`, phone: `06220000${String(i).padStart(2, '0')}`, profession: ['Comptable', 'Médecin', 'Entrepreneur', 'Avocat', 'Fonctionnaire'][i % 5], city: 'Casablanca' });
    const m = P({ relation: 'mother', firstName: ['Khadija', 'Meryem', 'Asmae', 'Houda', 'Samira'][i % 5], lastName: ln, email: `mere.${ln.toLowerCase().replace(/\s/g, '')}@demo.ma`, phone: `06330000${String(i).padStart(2, '0')}`, profession: ['Banquière', 'Professeure', 'Ingénieure', 'Infirmière', 'Designer'][i % 5], city: 'Casablanca' });
    S({ firstName: fn, lastName: ln, gender: g, birthDate: `${years[cls[i].level] + (i % 2)}-0${(i % 9) + 1}-1${i % 9}`, classId: cls[i].id, fatherId: f.id, motherId: m.id });
  });

  // Activités
  const A = (o) => db.insert('activities', { likes: [], comments: [], images: [], ...o });
  A({ authorId: admin.id, type: 'announcement', pinned: true, audience: 'all', title: 'Vacances d’hiver : reprise des cours le lundi 4 janvier', body: 'Chers parents, l’école sera fermée du 26 décembre au 3 janvier. Les cours reprendront normalement le lundi 4 janvier à 8h30. Toute l’équipe Valley School vous souhaite de très belles fêtes ! 🎄', createdAt: ago(5), likes: [fAlami.id, mBennani.id], comments: [{ id: 'c1', userId: mAlami.id, text: 'Merci et bonnes fêtes à toute l’équipe !', at: ago(3) }] });
  A({ authorId: tAmrani.id, type: 'activity', audience: cGS.id, title: 'Atelier peinture & couleurs en Grande Section 🎨', body: 'Cette semaine nos petits artistes ont découvert le mélange des couleurs primaires. Bravo à tous pour leur créativité !', createdAt: ago(28), likes: [mAlami.id] });
  A({ authorId: admin.id, type: 'event', audience: 'all', eventDate: day(16), title: 'Journée portes ouvertes', body: 'Venez découvrir nos locaux, rencontrer l’équipe pédagogique et visiter nos salles de Maternelle, Primaire, Collège et Lycée. Inscriptions 2027/2028 ouvertes sur place.', images: ['/img/building.jpg'], createdAt: ago(50) });
  A({ authorId: tBenali.id, type: 'activity', audience: c3AP.id, title: 'Sortie pédagogique au Musée des Sciences 🔬', body: 'Les élèves de 3AP-A ont participé à des ateliers d’expériences : électricité, magnétisme et le cycle de l’eau. Une journée riche en découvertes !', createdAt: ago(76), likes: [fAlami.id, mAlami.id, fBennani.id], comments: [{ id: 'c2', userId: fAlami.id, text: 'Adam n’arrête pas d’en parler 😄 merci !', at: ago(70) }] });
  A({ authorId: tIdrissi.id, type: 'announcement', audience: c3AP.id, title: 'Concours de lecture : inscriptions ouvertes 📖', body: 'Le concours de lecture à voix haute aura lieu en janvier. Les élèves peuvent choisir un texte de 1 page maximum.', createdAt: ago(120) });

  // Devoirs
  const H = (o) => db.insert('homework', { attachments: [], done: [], ...o });
  H({ classId: c3AP.id, teacherId: tBenali.id, subject: 'Mathématiques', title: 'Tables de multiplication 6 à 9', description: 'Apprendre les tables de 6 à 9 et faire les exercices 3, 4 et 5 page 42 du fichier.', dueDate: day(1), createdAt: ago(20) });
  H({ classId: c3AP.id, teacherId: tIdrissi.id, subject: 'Français', title: 'Rédaction : mon animal préféré', description: 'Écrire 8 à 10 lignes pour décrire ton animal préféré (aspect, habitudes, pourquoi tu l’aimes).', dueDate: day(3), createdAt: ago(30), done: [adam.id] });
  H({ classId: c3AP.id, teacherId: tTazi.id, subject: 'Arabe', title: 'حفظ القصيدة', description: 'حفظ الأبيات الأربعة الأولى من قصيدة "الشجرة" صفحة 57.', dueDate: day(4), createdAt: ago(32) });
  H({ classId: c3AP.id, teacherId: tBenali.id, subject: 'Sciences', title: 'Le cycle de l’eau', description: 'Dessiner et légender le cycle de l’eau.', dueDate: day(-2), createdAt: ago(100), done: [adam.id] });
  H({ classId: cGS.id, teacherId: tAmrani.id, subject: 'Éveil', title: 'Ramener une feuille d’arbre', description: 'Pour notre herbier de classe, ramener une feuille d’arbre séchée.', dueDate: day(2), createdAt: ago(10) });
  H({ classId: c1AC.id, teacherId: tBenali.id, subject: 'Mathématiques', title: 'Exercices nombres relatifs', description: 'Série n°4, exercices 1 à 6.', dueDate: day(2), createdAt: ago(12) });
  H({ classId: c6AP.id, teacherId: tIdrissi.id, subject: 'Français', title: 'Conjugaison : passé composé', description: 'Exercices 1 à 4 page 88.', dueDate: day(1), createdAt: ago(14) });

  // Absences
  const AT = (o) => db.insert('attendance', { period: '', note: '', justified: false, justification: null, ...o });
  AT({ studentId: adam.id, classId: c3AP.id, date: day(-3), status: 'absent', period: 'Matin', recordedBy: tIdrissi.id });
  AT({ studentId: adam.id, classId: c3AP.id, date: day(-9), status: 'late', period: '8h30', note: '15 min', recordedBy: tBenali.id, justified: true });
  AT({ studentId: adam.id, classId: c3AP.id, date: day(-15), status: 'absent', period: 'Journée', recordedBy: tIdrissi.id, justified: true, justification: 'Fièvre — certificat médical remis.' });
  AT({ studentId: lina.id, classId: cGS.id, date: day(-1), status: 'absent', period: 'Après-midi', recordedBy: tAmrani.id, justification: 'Rendez-vous chez le dentiste.' });
  AT({ studentId: others[0].id, classId: c3AP.id, date: day(0), status: 'absent', period: 'Matin', recordedBy: tIdrissi.id });
  AT({ studentId: others[2].id, classId: c6AP.id, date: day(-2), status: 'late', period: '14h30', recordedBy: tBenali.id });
  for (let i = 1; i < 13; i++) {
    const st = db.all('students')[(i * 7) % db.all('students').length];
    if (st.id !== adam.id && i % 3) AT({ studentId: st.id, classId: st.classId, date: day(-i), status: i % 4 ? 'absent' : 'late', recordedBy: tBenali.id, justified: i % 2 === 0 });
  }

  // Notifications démo pour les parents Alami
  [fAlami.id, mAlami.id].forEach((uid) => {
    db.insert('notifications', { userId: uid, type: 'homework', title: '📚 Nouveau devoir — Mathématiques', body: 'Tables de multiplication 6 à 9', link: '#/homework', read: false, createdAt: ago(20) });
    db.insert('notifications', { userId: uid, type: 'absence', title: '⚠️ Absence signalée', body: `Adam Alami était absent(e) le ${day(-3).split('-').reverse().join('/')} (Matin).`, link: '#/absences', read: false, createdAt: ago(70) });
    db.insert('notifications', { userId: uid, type: 'activity', title: '📢 Vacances d’hiver', body: 'Reprise des cours le lundi 4 janvier', link: '#/feed', read: true, createdAt: ago(5) });
  });

  db.insert('registrations', {
    status: 'pending', ref: 'VS-DEMO01', level: 'Primaire', desiredClass: '3AP', message: 'Nous déménageons à Casablanca en janvier.', createdAt: ago(8),
    student: { firstName: 'Sami', lastName: 'Lazrak', gender: 'M', birthDate: '2018-07-14', birthPlace: 'Rabat', previousSchool: 'École Al Andalous, Rabat' },
    father: { firstName: 'Tarik', lastName: 'Lazrak', phone: '0644000001', email: 't.lazrak@demo.ma', profession: 'Pilote', employer: 'Royal Air Maroc' },
    mother: { firstName: 'Ghita', lastName: 'Lazrak', phone: '0644000002', email: 'g.lazrak@demo.ma', profession: 'Avocate', employer: 'Cabinet Lazrak' },
  });
  console.log('🌱 Données de démonstration créées.');
  return db.commit();
}

async function seedIfEmpty() { if (!db.all('users').length) await seed(); }

if (require.main === module) db.ready().then(seed).then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
module.exports = { seed, seedIfEmpty };
