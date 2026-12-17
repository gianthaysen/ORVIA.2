/* Friert Rechenmodule einer frueheren Fassung als eine Datei ein (Vergleichsmodell A der Messgrundlage, v8-485).
   node app/tools/gen-frozen.mjs <commit> <name>   — nur zum Anlegen einer NEUEN Startfassung. Die bestehende wird nie neu erzeugt
   (Test frozen_baseline_v485 prueft Inhalt und Pruefsumme). Der Quelltext bleibt Zeichen fuer Zeichen gleich, jedes Modul bekommt nur einen
   eigenen Namensraum: kein Zugriff auf ORVIA, Profil oder Datenbank der laufenden App. */
import { execFileSync } from 'node:child_process'; import crypto from 'node:crypto'; import fs from 'node:fs';
const files = ['evidence', 'performance-zones', 'performance-resolver', 'athlete-model'].map(f => 'app/js/engine/' + f + '.js');
const git = a => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 1 << 26 }), sha = s => crypto.createHash('sha256').update(s).digest('hex');
export function freeze(commit, name, more = []) {
const list = files.concat(more), src = list.map(f => git(['show', commit + ':' + f])), meta = { name, build: (git(['show', commit + ':app/index.html']).match(/orvia-(v8-[\d.]+)/) || [])[1], files: list.map((f, i) => ({ file: f, sha256: sha(src[i]) })) };
return '/* ERZEUGT von app/tools/gen-frozen.mjs — NICHT BEARBEITEN. Eingefrorene Rechenmodule ' + meta.build + '. Nur Vergleich, nie Trainingsentscheidung. */\n' +
  '(function (root) {\n  var make = function (ORVIA, DB, window, document, localStorage, PROFILE, module) {\n    var globalThis = { ORVIA: ORVIA };\n' + src.map((s, i) => '/* ==== ' + list[i] + ' ==== */\n' + s).join('\n') + '\n    return ORVIA;\n  };\n' +
  '  var O = root.ORVIA = root.ORVIA || {}; O.frozen = O.frozen || {};\n  O.frozen[' + JSON.stringify(name) + '] = { meta: ' + JSON.stringify(meta) + ', make: function (env, db) { return make(env || {}, db || {}); } };\n})(typeof globalThis !== \'undefined\' ? globalThis : this);\n';
}
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) { const [commit, name] = process.argv.slice(2), file = 'app/js/baseline/' + name + '.js'; if (fs.existsSync(file)) { console.error(file + ' gibt es schon. Eine Startfassung wird nie ueberschrieben.'); process.exit(1); } const out = freeze(commit, name); fs.writeFileSync(file, out); console.log(name, out.length, sha(out)); }
