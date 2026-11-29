// Legt ein Türchen-Grundgerüst an:  node tools/new-door.mjs 7 [spiel]      (spiel: catch | memory | sequence | slide | word | odd | numbers | lightsout | timing | maze | hangman | stack | runner | whack)
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), n = Number(process.argv[2]), game = process.argv[3];
if (!(n >= 1 && n <= 24)) { console.error('Aufruf: node tools/new-door.mjs <1-24> [spiel]'); process.exit(1); }
const dir = path.join(root, 'content', 'door' + String(n).padStart(2, '0')), file = path.join(dir, 'door.json');
if (fs.existsSync(file)) { console.error('Existiert schon: ' + file); process.exit(1); }
const games = { catch: { type: 'catch', count: 8, intro: 'Fange 8 Schneeflocken!' }, memory: { type: 'memory', pairs: 6, intro: 'Finde alle Paare!' }, sequence: { type: 'sequence', rounds: 4, intro: 'Merk dir die Lichter!' }, slide: { type: 'slide', intro: 'Schiebe das Bild zurecht!' }, word: { type: 'word', word: 'GLUEHWEIN', intro: 'Welches Wort ist gesucht?' }, odd: { type: 'odd' }, numbers: { type: 'numbers' }, lightsout: { type: 'lightsout' }, timing: { type: 'timing' }, maze: { type: 'maze' }, hangman: { type: 'hangman', word: 'WEIHNACHTEN', hint: 'Das feiern wir bald' }, stack: { type: 'stack' }, runner: { type: 'runner' }, whack: { type: 'whack' } };
const door = { title: `Türchen ${n}`, icon: '🎁', ...(game ? { minigame: games[game] || games.catch } : {}), blocks: [{ type: 'text', heading: 'Überschrift', text: 'Hier steht dein Text.', signature: 'Dein …' }] };
fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(file, JSON.stringify(door, null, 2) + '\n');
console.log('Angelegt: ' + file + '\nFotos/Audio/Video einfach in denselben Ordner legen und mit "file": "name.jpg" einbinden. Danach: npm run check');
