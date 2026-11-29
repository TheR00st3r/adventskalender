// Modell-Vorschau: node view-model.mjs owl [ty] [dist]  -> screenshots/model-<name>-<yaw>.png
import { chromium } from 'playwright'; import { spawn } from 'node:child_process'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), name = process.argv[2] || 'owl', ty = process.argv[3] || '0.6', d = process.argv[4] || '3';
const srv = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT: 3995, ADMIN_TOKEN: 'x' }, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 1200));
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }); const p = await b.newPage({ viewport: { width: 640, height: 640 } });
p.on('console', (m) => console.log(m.text()));
for (const yaw of [0, 0.9, 2.3, 3.14]) { await p.goto(`http://localhost:3995/_view.html?m=${name}&yaw=${yaw}&ty=${ty}&d=${d}`); await p.waitForFunction(() => window.READY, null, { timeout: 20000 }); await p.screenshot({ path: path.join(root, 'screenshots', `model-${name}-${yaw}.png`) }); }
await b.close(); srv.kill();
