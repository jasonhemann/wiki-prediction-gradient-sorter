const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const userscriptPath = path.resolve(__dirname, "..", "wiki-prediction-gradient-sorter.user.js");
const source = fs.readFileSync(userscriptPath, "utf8");
const appendedNodes = [];

const context = {
  console,
  Set,
  Map,
  Array,
  Math,
  Number,
  String,
  RegExp,
  document: {
    getElementById() {
      return null;
    },
    createElement(tagName) {
      return {
        tagName,
        id: "",
        textContent: ""
      };
    },
    head: {
      appendChild(node) {
        appendedNodes.push(node);
      }
    },
    querySelectorAll() {
      return [];
    }
  }
};

context.window = context;
context.globalThis = context;

vm.createContext(context);
vm.runInContext(source, context, { filename: userscriptPath });

const Core = context.WikiPredictionSorterCore;

assert(Core, "userscript should expose WikiPredictionSorterCore");
assert.strictEqual(appendedNodes.length, 1);
assert.strictEqual(appendedNodes[0].id, "wpsbp-userscript-style");

function score(text) {
  const parsed = Core.parseRating(text);
  return parsed && parsed.score;
}

assert.strictEqual(score("Solid D"), 0);
assert.strictEqual(score("Safe Democratic"), 0);
assert.strictEqual(score("Likely D"), 1);
assert.strictEqual(score("Lean D (flip)"), 2);
assert.strictEqual(score("Tilt D"), 3);
assert.strictEqual(score("Tossup"), 4);
assert.strictEqual(score("Tilt R"), 5);
assert.strictEqual(score("Lean Republican"), 6);
assert.strictEqual(score("Likely R"), 7);
assert.strictEqual(score("Solid R"), 8);
assert.strictEqual(Core.parseRating("60.10% R"), null);

const labour = Core.parseRating("Likely Labour");
const conservative = Core.parseRating("Lean Conservative");
const twoPartyAxis = Core.inferAxis([
  { rating: labour },
  { rating: conservative }
]);

assert.strictEqual(labour.score, null);
assert.strictEqual(Core.formatDirection(Core.DIRECTIONS.D_TO_R, twoPartyAxis), "Labour -> Conservative");
assert.strictEqual(Core.scoreRating(labour, twoPartyAxis), 1);
assert.strictEqual(Core.scoreRating(conservative, twoPartyAxis), 6);

const multiPartyAxis = Core.inferAxis([
  { rating: Core.parseRating("Likely Labour") },
  { rating: Core.parseRating("Lean Conservative") },
  { rating: Core.parseRating("Safe SNP") }
]);

assert.strictEqual(multiPartyAxis, null);

const independentAxis = Core.inferAxis([
  { rating: Core.parseRating("Safe D"), colorHint: "rgb(40, 90, 210)" },
  { rating: Core.parseRating("Safe R"), colorHint: "rgb(210, 60, 60)" },
  { rating: Core.parseRating("Likely I"), colorHint: "rgb(55, 100, 220)" }
]);

assert.strictEqual(independentAxis.leftLabel, "D/I");
assert.strictEqual(independentAxis.rightLabel, "R");
assert.strictEqual(independentAxis.groupMap.I, independentAxis.leftKey);
assert.strictEqual(Core.scoreRating(Core.parseRating("Likely I"), independentAxis), 1);

const unresolvedThreeColorAxis = Core.inferAxis([
  { rating: Core.parseRating("Safe D"), colorHint: "rgb(40, 90, 210)" },
  { rating: Core.parseRating("Safe R"), colorHint: "rgb(210, 60, 60)" },
  { rating: Core.parseRating("Safe Green"), colorHint: "rgb(60, 170, 90)" }
]);

assert.strictEqual(unresolvedThreeColorAxis, null);

const rows = [
  { values: { cook: 0, ie: 1, sabato: 2 }, originalIndex: 0 },
  { values: { cook: 1, ie: 2, sabato: 3 }, originalIndex: 1 },
  { values: { cook: 2, ie: 2, sabato: 4 }, originalIndex: 2 }
];
const solution = Core.solveColumnOrder(rows, ["cook", "ie", "sabato"], {
  direction: Core.DIRECTIONS.D_TO_R
});

assert.deepStrictEqual(Array.from(solution.order), ["cook", "ie", "sabato"]);
assert.strictEqual(solution.fit, 1);

const reversed = Core.solveColumnOrder(rows, ["cook", "ie", "sabato"], {
  direction: Core.DIRECTIONS.R_TO_D
});

assert.deepStrictEqual(Array.from(reversed.order), ["sabato", "ie", "cook"]);
assert.strictEqual(reversed.fit, 1);

const mixedRows = [
  { values: { a: 0, b: 2, c: 1 }, originalIndex: 0 },
  { values: { a: 1, b: 0, c: 2 }, originalIndex: 1 },
  { values: { a: 2, b: 1, c: 3 }, originalIndex: 2 }
];
const mixed = Core.solveColumnOrder(mixedRows, ["a", "b", "c"], {
  direction: Core.DIRECTIONS.D_TO_R
});

assert.strictEqual(mixed.order.length, 3);
assert(mixed.fit > 0 && mixed.fit < 1);

const sortedRows = Core.sortRowEntries([
  { values: { cook: 8, ie: 8 }, originalIndex: 0, name: "safe-r" },
  { values: { cook: 4, ie: 5 }, originalIndex: 1, name: "tossup" },
  { values: { cook: 0, ie: 1 }, originalIndex: 2, name: "safe-d" }
], {
  direction: Core.DIRECTIONS.D_TO_R,
  columnOrder: ["cook", "ie"]
});

assert.deepStrictEqual(Array.from(sortedRows, (row) => row.name), ["safe-d", "tossup", "safe-r"]);

console.log("userscript tests passed");
