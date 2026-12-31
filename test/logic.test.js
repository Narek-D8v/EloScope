const test = require('node:test'), assert = require('node:assert'), vm = require('vm'), fs = require('fs');
function load(file, storage) {
  const window = {};
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), { window, localStorage: storage, console });
  return window;
}
test('ничья по времени', () => {
  const r = load('js/rating.js', {}).EloRating;
  assert.ok(r.timeoutDraw('nn', ''));
  assert.ok(!r.timeoutDraw('nn', 'p'));
  assert.ok(!r.timeoutDraw('r', ''));
});
test('архив при переполнении сохраняет то, что помещается', () => {
  let saved = '[{},{},{}]';
  const a = load('js/archive.js', { getItem: () => saved, setItem: (k, v) => { if (JSON.parse(v).length > 2) throw new Error('quota'); saved = v; } }).EloArchive;
  a.add({ moves: [], color: 'w' });
  assert.strictEqual(JSON.parse(saved).length, 2);
});
test('классификация ходов', () => {
  const c = load('js/analysis.js', {}).EloAnalysis.classifyMove;
  assert.strictEqual(c({ forced: true }), 'forced');
  assert.strictEqual(c({ winDrop: 20, winBefore: 90, winAfter: 70 }), 'miss');
  assert.strictEqual(c({ winDrop: 40, winBefore: 60, winAfter: 20 }), 'blunder');
});
test('все ходы уроков легальны', () => {
  const box = { exports: {} };
  vm.runInNewContext(fs.readFileSync('vendor/chess-0.10.3.min.js', 'utf8'), box);
  const data = {};
  vm.runInNewContext(fs.readFileSync('js/openings.js', 'utf8'), data);
  for (const o of data.OPENINGS) {
    const game = new box.exports.Chess();
    for (const [san] of o.moves) assert.ok(game.move(san), o.name + ': ' + san);
  }
});
