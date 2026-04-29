// ==UserScript==
// @name         Wiki Prediction Gradient Sorter
// @namespace    https://github.com/jasonhemann/wiki-prediction-gradient-sorter
// @version      0.1.0
// @description  Adds gradient sorting controls to Wikipedia election prediction tables.
// @author       jhemann
// @license      MIT
// @homepageURL  https://github.com/jasonhemann/wiki-prediction-gradient-sorter
// @supportURL   https://github.com/jasonhemann/wiki-prediction-gradient-sorter/issues
// @match        https://*.wikipedia.org/wiki/*
// @match        https://*.wikipedia.org/w/index.php*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(function injectWikiPredictionSorterCss() {
  "use strict";

  if (document.getElementById("wpsbp-userscript-style")) {
    return;
  }

  var style = document.createElement("style");
  style.id = "wpsbp-userscript-style";
  style.textContent = ".wpsbp-controls {\n  align-items: center;\n  border-bottom: 1px solid var(--border-color-base, #a2a9b1);\n  border-top: 1px solid var(--border-color-base, #a2a9b1);\n  display: flex;\n  flex-wrap: wrap;\n  gap: 6px;\n  margin: 0.75em 0;\n  padding: 6px 0;\n}\n\n.wpsbp-label {\n  color: var(--color-subtle, #54595d);\n  font-size: 0.875rem;\n  font-weight: 600;\n  margin-right: 2px;\n}\n\n.wpsbp-controls button {\n  background: var(--background-color-interactive-subtle, #f8f9fa);\n  border: 1px solid var(--border-color-base, #a2a9b1);\n  border-radius: 3px;\n  color: var(--color-base, #202122);\n  cursor: pointer;\n  font: inherit;\n  font-size: 0.875rem;\n  line-height: 1.25;\n  min-height: 28px;\n  padding: 4px 8px;\n}\n\n.wpsbp-controls button:hover,\n.wpsbp-controls button:focus {\n  background: var(--background-color-progressive-subtle, #eaf3ff);\n  border-color: var(--border-color-progressive, #36c);\n}\n\n.wpsbp-controls button:active {\n  background: var(--background-color-progressive-subtle, #d8e9ff);\n}\n\n.wpsbp-status {\n  color: var(--color-subtle, #54595d);\n  font-size: 0.8125rem;\n  margin-left: 4px;\n}\n\n.wpsbp-sorted {\n  outline: 2px solid rgba(51, 102, 204, 0.2);\n  outline-offset: 1px;\n}\n";
  document.head.appendChild(style);
})();

(function initCore(root, factory) {
  var api = factory();

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (root) {
    root.WikiPredictionSorterCore = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function buildCore() {
  "use strict";

  var MAX_SCORE = 8;
  var DIRECTIONS = {
    D_TO_R: "D_TO_R",
    R_TO_D: "R_TO_D"
  };
  var KNOWN_SIDES = [
    {
      key: "D",
      label: "D",
      aliases: ["democratic", "democrat", "dem", "d"]
    },
    {
      key: "R",
      label: "R",
      aliases: ["republican", "gop", "rep", "r"]
    },
    {
      key: "I",
      label: "I",
      aliases: ["independent", "independents", "indy", "ind", "i"]
    }
  ];

  function normalizeRatingText(input) {
    return String(input || "")
      .replace(/\[[^\]]*\]/g, " ")
      .replace(/\([^)]*flip[^)]*\)/gi, " ")
      .replace(/[\u00a0\r\n\t]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
  }

  function parseRating(input) {
    var text = normalizeRatingText(input);

    if (!text) {
      return null;
    }

    if (/\b(toss[\s-]*up|tossup|too close to call|no clear favorite)\b/.test(text)) {
      return {
        score: 4,
        party: "T",
        sideKey: null,
        sideLabel: "Tossup",
        offset: 4,
        strength: "tossup",
        label: "Tossup"
      };
    }

    var strength = null;
    var offset = null;

    if (/\b(safe|solid)\b/.test(text)) {
      strength = "safe";
      offset = 0;
    } else if (/\blikely\b/.test(text)) {
      strength = "likely";
      offset = 1;
    } else if (/\blean(?:s|ing)?\b/.test(text)) {
      strength = "lean";
      offset = 2;
    } else if (/\btilt(?:s|ing)?\b/.test(text)) {
      strength = "tilt";
      offset = 3;
    }

    if (offset === null) {
      return null;
    }

    var side = parseSide(text);

    if (!side) {
      return null;
    }

    var parsed = {
      score: null,
      party: side.key,
      sideKey: side.key,
      sideLabel: side.label,
      offset: offset,
      strength: strength,
      label: titleCase(strength) + " " + side.label
    };

    if (side.key === "D") {
      parsed.score = offset;
    } else if (side.key === "R") {
      parsed.score = MAX_SCORE - offset;
    }

    return parsed;
  }

  function parseSide(text) {
    var knownMatches = KNOWN_SIDES.filter(function sideMatches(side) {
      return side.aliases.some(function aliasMatches(alias) {
        return new RegExp("\\b" + escapeRegex(alias) + "\\b").test(text);
      });
    });

    if (knownMatches.length === 1) {
      return {
        key: knownMatches[0].key,
        label: knownMatches[0].label
      };
    }

    if (knownMatches.length > 1) {
      return null;
    }

    var fragment = text
      .replace(/\b(safe|solid|likely|lean(?:s|ing)?|tilt(?:s|ing)?)\b/g, " ")
      .replace(/\b(gain|hold|pickup|pick-up|flip|retention|retains?|favou?red|seat)\b/g, " ")
      .replace(/[^a-z0-9&'\s-]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    if (!/[a-z]/.test(fragment)) {
      return null;
    }

    var words = fragment.split(/\s+/).filter(Boolean);

    if (!words.length || words.length > 4) {
      return null;
    }

    return {
      key: canonicalSideKey(words.join(" ")),
      label: formatSideLabel(words.join(" "))
    };
  }

  function canonicalSideKey(value) {
    return String(value || "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  function formatSideLabel(value) {
    var words = String(value || "").trim().split(/\s+/).filter(Boolean);

    return words.map(function formatWord(word) {
      if (word.length <= 4) {
        return word.toUpperCase();
      }

      return titleCase(word);
    }).join(" ");
  }

  function escapeRegex(value) {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function titleCase(value) {
    return String(value || "").replace(/^\w/, function upper(match) {
      return match.toUpperCase();
    });
  }

  function orientedScore(score, direction) {
    if (!Number.isFinite(score)) {
      return null;
    }

    return direction === DIRECTIONS.R_TO_D ? MAX_SCORE - score : score;
  }

  function getScore(row, columnId) {
    if (!row) {
      return null;
    }

    var source = row.values || row;
    var value = source[columnId];

    return Number.isFinite(value) ? value : null;
  }

  function summarizeRow(row, columnIds) {
    var values = [];

    columnIds.forEach(function collect(columnId) {
      var score = getScore(row, columnId);

      if (Number.isFinite(score)) {
        values.push(score);
      }
    });

    if (!values.length) {
      return {
        count: 0,
        mean: null,
        median: null,
        min: null,
        max: null,
        spread: null
      };
    }

    values.sort(function compareNumbers(a, b) {
      return a - b;
    });

    var sum = values.reduce(function add(total, value) {
      return total + value;
    }, 0);

    var midpoint = Math.floor(values.length / 2);
    var median = values.length % 2
      ? values[midpoint]
      : (values[midpoint - 1] + values[midpoint]) / 2;

    return {
      count: values.length,
      mean: sum / values.length,
      median: median,
      min: values[0],
      max: values[values.length - 1],
      spread: values[values.length - 1] - values[0]
    };
  }

  function inferAxis(observations) {
    var sideCounts = {};
    var sideLabels = {};
    var sideColors = {};
    var firstSeen = [];

    observations.forEach(function collectObservation(observation) {
      var rating = observation && (observation.rating || observation.parsed || observation);

      if (!rating || !rating.sideKey) {
        return;
      }

      if (!sideCounts[rating.sideKey]) {
        sideCounts[rating.sideKey] = 0;
        sideLabels[rating.sideKey] = rating.sideLabel || rating.sideKey;
        firstSeen.push(rating.sideKey);
      }

      sideCounts[rating.sideKey] += 1;

      var colorHint = observation.colorHint || rating.colorHint;
      var color = parseColor(colorHint);

      if (color) {
        sideColors[rating.sideKey] = sideColors[rating.sideKey] || [];
        sideColors[rating.sideKey].push(color);
      }
    });

    var sideKeys = Object.keys(sideCounts).sort(function byFirstSeen(a, b) {
      return firstSeen.indexOf(a) - firstSeen.indexOf(b);
    });

    if (sideKeys.length === 2) {
      return makeAxis([sideKeys[0]], [sideKeys[1]], sideLabels, sideCounts, firstSeen);
    }

    if (sideKeys.length > 2) {
      return inferColorGroupedAxis(sideKeys, sideLabels, sideCounts, sideColors, firstSeen);
    }

    return null;
  }

  function scoreRating(rating, axis) {
    if (!rating || !axis) {
      return null;
    }

    if (rating.strength === "tossup") {
      return 4;
    }

    var sideKey = axis.groupMap[rating.sideKey] || rating.sideKey;

    if (sideKey === axis.leftKey) {
      return rating.offset;
    }

    if (sideKey === axis.rightKey) {
      return MAX_SCORE - rating.offset;
    }

    return null;
  }

  function inferColorGroupedAxis(sideKeys, sideLabels, sideCounts, sideColors, firstSeen) {
    var colorsBySide = {};
    var largestDistance = -1;
    var seeds = null;

    for (var i = 0; i < sideKeys.length; i += 1) {
      var sideKey = sideKeys[i];
      var color = averageColor(sideColors[sideKey]);

      if (!color) {
        return null;
      }

      colorsBySide[sideKey] = color;
    }

    for (var a = 0; a < sideKeys.length; a += 1) {
      for (var b = a + 1; b < sideKeys.length; b += 1) {
        var distance = colorDistance(colorsBySide[sideKeys[a]], colorsBySide[sideKeys[b]]);

        if (distance > largestDistance) {
          largestDistance = distance;
          seeds = [sideKeys[a], sideKeys[b]];
        }
      }
    }

    if (!seeds || largestDistance < 50) {
      return null;
    }

    var leftSeed = seeds[0];
    var rightSeed = seeds[1];
    var leftGroup = [];
    var rightGroup = [];
    var maximumFamilyDistance = Math.max(80, largestDistance * 0.45);

    sideKeys.forEach(function assignSide(sideKey) {
      var leftDistance = colorDistance(colorsBySide[sideKey], colorsBySide[leftSeed]);
      var rightDistance = colorDistance(colorsBySide[sideKey], colorsBySide[rightSeed]);
      var nearestDistance = Math.min(leftDistance, rightDistance);

      if (sideKey !== leftSeed && sideKey !== rightSeed && nearestDistance > maximumFamilyDistance) {
        return;
      }

      if (leftDistance <= rightDistance) {
        leftGroup.push(sideKey);
      } else {
        rightGroup.push(sideKey);
      }
    });

    if (leftGroup.length + rightGroup.length !== sideKeys.length || !leftGroup.length || !rightGroup.length) {
      return null;
    }

    var ordered = orderAxisGroups(leftGroup, rightGroup, firstSeen);

    return makeAxis(ordered.left, ordered.right, sideLabels, sideCounts, firstSeen);
  }

  function orderAxisGroups(firstGroup, secondGroup, firstSeen) {
    if (firstGroup.indexOf("D") !== -1 && secondGroup.indexOf("R") !== -1) {
      return {
        left: firstGroup,
        right: secondGroup
      };
    }

    if (secondGroup.indexOf("D") !== -1 && firstGroup.indexOf("R") !== -1) {
      return {
        left: secondGroup,
        right: firstGroup
      };
    }

    var firstIndex = earliestSideIndex(firstGroup, firstSeen);
    var secondIndex = earliestSideIndex(secondGroup, firstSeen);

    return firstIndex <= secondIndex
      ? { left: firstGroup, right: secondGroup }
      : { left: secondGroup, right: firstGroup };
  }

  function makeAxis(leftGroup, rightGroup, sideLabels, sideCounts, firstSeen) {
    var grouped = leftGroup.length > 1 || rightGroup.length > 1;
    var leftKey = grouped ? "group:" + leftGroup.join("+") : leftGroup[0];
    var rightKey = grouped ? "group:" + rightGroup.join("+") : rightGroup[0];
    var groupMap = {};

    if (grouped) {
      leftGroup.forEach(function mapLeft(sideKey) {
        groupMap[sideKey] = leftKey;
      });
      rightGroup.forEach(function mapRight(sideKey) {
        groupMap[sideKey] = rightKey;
      });
    }

    return {
      leftKey: leftKey,
      rightKey: rightKey,
      leftLabel: formatSideGroupLabel(leftGroup, sideLabels, sideCounts, firstSeen),
      rightLabel: formatSideGroupLabel(rightGroup, sideLabels, sideCounts, firstSeen),
      groupMap: groupMap
    };
  }

  function formatSideGroupLabel(group, sideLabels, sideCounts, firstSeen) {
    var sortedGroup = group.slice().sort(function compareSides(a, b) {
      var priorityDifference = sideLabelPriority(a) - sideLabelPriority(b);

      if (priorityDifference) {
        return priorityDifference;
      }

      var countDifference = (sideCounts[b] || 0) - (sideCounts[a] || 0);

      if (countDifference) {
        return countDifference;
      }

      return firstSeen.indexOf(a) - firstSeen.indexOf(b);
    });
    var labels = sortedGroup.map(function mapLabel(sideKey) {
      return sideLabels[sideKey] || sideKey;
    });

    if (labels.length > 3) {
      return labels.slice(0, 3).join("/") + "+";
    }

    return labels.join("/");
  }

  function sideLabelPriority(sideKey) {
    if (sideKey === "D" || sideKey === "R") {
      return 0;
    }

    return sideKey === "I" ? 1 : 2;
  }

  function earliestSideIndex(group, firstSeen) {
    return group.reduce(function earliest(best, sideKey) {
      var index = firstSeen.indexOf(sideKey);

      return index === -1 ? best : Math.min(best, index);
    }, Infinity);
  }

  function parseColor(value) {
    var match = String(value || "").match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([.\d]+))?\)/i);

    if (!match) {
      return null;
    }

    if (match[4] !== undefined && Number(match[4]) === 0) {
      return null;
    }

    return {
      r: Number(match[1]),
      g: Number(match[2]),
      b: Number(match[3])
    };
  }

  function averageColor(colors) {
    if (!colors || !colors.length) {
      return null;
    }

    var totals = colors.reduce(function sumColor(accumulator, color) {
      accumulator.r += color.r;
      accumulator.g += color.g;
      accumulator.b += color.b;
      return accumulator;
    }, { r: 0, g: 0, b: 0 });

    return {
      r: totals.r / colors.length,
      g: totals.g / colors.length,
      b: totals.b / colors.length
    };
  }

  function colorDistance(a, b) {
    var r = a.r - b.r;
    var g = a.g - b.g;
    var bDiff = a.b - b.b;

    return Math.sqrt((r * r) + (g * g) + (bDiff * bDiff));
  }

  function solveColumnOrder(rows, columnIds, options) {
    var direction = options && options.direction === DIRECTIONS.R_TO_D
      ? DIRECTIONS.R_TO_D
      : DIRECTIONS.D_TO_R;
    var columns = columnIds.slice();
    var lossMatrix = buildLossMatrix(rows, columns, direction);
    var solution = columns.length <= 15
      ? solveByDynamicProgramming(columns, lossMatrix)
      : solveByLocalSearch(rows, columns, lossMatrix, direction);
    var totalLossSpace = totalPairLossSpace(lossMatrix);
    var fit = totalLossSpace > 0 ? 1 - (solution.loss / totalLossSpace) : 1;

    return {
      order: solution.order,
      loss: solution.loss,
      fit: clamp(fit, 0, 1),
      method: columns.length <= 15 ? "exact" : "heuristic",
      direction: direction
    };
  }

  function buildLossMatrix(rows, columns, direction) {
    var size = columns.length;
    var matrix = Array.from({ length: size }, function makeRow() {
      return Array(size).fill(0);
    });

    for (var a = 0; a < size; a += 1) {
      for (var b = 0; b < size; b += 1) {
        if (a === b) {
          continue;
        }

        var loss = 0;

        rows.forEach(function addRowLoss(row) {
          var scoreA = orientedScore(getScore(row, columns[a]), direction);
          var scoreB = orientedScore(getScore(row, columns[b]), direction);

          if (scoreA === null || scoreB === null) {
            return;
          }

          if (scoreA > scoreB) {
            loss += scoreA - scoreB;
          }
        });

        matrix[a][b] = loss;
      }
    }

    return matrix;
  }

  function solveByDynamicProgramming(columns, lossMatrix) {
    var count = columns.length;

    if (count <= 1) {
      return {
        order: columns.slice(),
        loss: 0
      };
    }

    var stateCount = Math.pow(2, count);
    var dp = Array(stateCount).fill(Infinity);
    var parent = Array(stateCount).fill(null);
    dp[0] = 0;

    for (var mask = 0; mask < stateCount; mask += 1) {
      if (!Number.isFinite(dp[mask])) {
        continue;
      }

      for (var next = 0; next < count; next += 1) {
        var bit = 1 << next;

        if (mask & bit) {
          continue;
        }

        var incrementalLoss = 0;

        for (var previous = 0; previous < count; previous += 1) {
          if (mask & (1 << previous)) {
            incrementalLoss += lossMatrix[previous][next];
          }
        }

        var nextMask = mask | bit;
        var candidate = dp[mask] + incrementalLoss;

        if (candidate < dp[nextMask]) {
          dp[nextMask] = candidate;
          parent[nextMask] = {
            previousMask: mask,
            columnIndex: next
          };
        }
      }
    }

    var fullMask = stateCount - 1;
    var orderIndexes = [];
    var cursor = fullMask;

    while (cursor) {
      var step = parent[cursor];
      orderIndexes.push(step.columnIndex);
      cursor = step.previousMask;
    }

    orderIndexes.reverse();

    return {
      order: orderIndexes.map(function mapColumn(index) {
        return columns[index];
      }),
      loss: dp[fullMask]
    };
  }

  function solveByLocalSearch(rows, columns, lossMatrix, direction) {
    var averages = columnAverages(rows, columns, direction);
    var order = columns.slice().sort(function compareColumns(a, b) {
      return averages[a] - averages[b];
    });
    var bestLoss = orderLoss(order, columns, lossMatrix);
    var improved = true;

    while (improved) {
      improved = false;

      for (var from = 0; from < order.length; from += 1) {
        for (var to = 0; to < order.length; to += 1) {
          if (from === to) {
            continue;
          }

          var candidate = moveItem(order, from, to);
          var candidateLoss = orderLoss(candidate, columns, lossMatrix);

          if (candidateLoss < bestLoss) {
            order = candidate;
            bestLoss = candidateLoss;
            improved = true;
          }
        }
      }
    }

    return {
      order: order,
      loss: bestLoss
    };
  }

  function columnAverages(rows, columns, direction) {
    var averages = {};

    columns.forEach(function averageColumn(columnId) {
      var total = 0;
      var count = 0;

      rows.forEach(function collect(row) {
        var score = orientedScore(getScore(row, columnId), direction);

        if (score === null) {
          return;
        }

        total += score;
        count += 1;
      });

      averages[columnId] = count ? total / count : 4;
    });

    return averages;
  }

  function moveItem(order, from, to) {
    var copy = order.slice();
    var item = copy.splice(from, 1)[0];
    copy.splice(to, 0, item);
    return copy;
  }

  function orderLoss(order, columns, lossMatrix) {
    var indexByColumn = {};

    columns.forEach(function indexColumn(columnId, index) {
      indexByColumn[columnId] = index;
    });

    var loss = 0;

    for (var i = 0; i < order.length; i += 1) {
      for (var j = i + 1; j < order.length; j += 1) {
        loss += lossMatrix[indexByColumn[order[i]]][indexByColumn[order[j]]];
      }
    }

    return loss;
  }

  function totalPairLossSpace(lossMatrix) {
    var total = 0;

    for (var i = 0; i < lossMatrix.length; i += 1) {
      for (var j = i + 1; j < lossMatrix.length; j += 1) {
        total += lossMatrix[i][j] + lossMatrix[j][i];
      }
    }

    return total;
  }

  function sortRowEntries(rowEntries, options) {
    var direction = options && options.direction === DIRECTIONS.R_TO_D
      ? DIRECTIONS.R_TO_D
      : DIRECTIONS.D_TO_R;
    var columnOrder = options && options.columnOrder ? options.columnOrder.slice() : [];

    return rowEntries.slice().sort(function compareRows(a, b) {
      var summaryA = summarizeRow(a, columnOrder);
      var summaryB = summarizeRow(b, columnOrder);
      var orientedMeanA = orientSummaryValue(summaryA.mean, direction);
      var orientedMeanB = orientSummaryValue(summaryB.mean, direction);
      var meanDifference = compareNullable(orientedMeanA, orientedMeanB);

      if (meanDifference) {
        return meanDifference;
      }

      var orientedMedianA = orientSummaryValue(summaryA.median, direction);
      var orientedMedianB = orientSummaryValue(summaryB.median, direction);
      var medianDifference = compareNullable(orientedMedianA, orientedMedianB);

      if (medianDifference) {
        return medianDifference;
      }

      for (var i = 0; i < columnOrder.length; i += 1) {
        var valueA = orientedScore(getScore(a, columnOrder[i]), direction);
        var valueB = orientedScore(getScore(b, columnOrder[i]), direction);
        var valueDifference = compareNullable(valueA, valueB);

        if (valueDifference) {
          return valueDifference;
        }
      }

      return (a.originalIndex || 0) - (b.originalIndex || 0);
    });
  }

  function orientSummaryValue(value, direction) {
    return Number.isFinite(value) && direction === DIRECTIONS.R_TO_D
      ? MAX_SCORE - value
      : value;
  }

  function compareNullable(a, b) {
    var aMissing = !Number.isFinite(a);
    var bMissing = !Number.isFinite(b);

    if (aMissing && bMissing) {
      return 0;
    }

    if (aMissing) {
      return 1;
    }

    if (bMissing) {
      return -1;
    }

    return a - b;
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function formatDirection(direction, axis) {
    var leftLabel = axis && axis.leftLabel ? axis.leftLabel : "D";
    var rightLabel = axis && axis.rightLabel ? axis.rightLabel : "R";

    return direction === DIRECTIONS.R_TO_D
      ? rightLabel + " -> " + leftLabel
      : leftLabel + " -> " + rightLabel;
  }

  return {
    DIRECTIONS: DIRECTIONS,
    MAX_SCORE: MAX_SCORE,
    normalizeRatingText: normalizeRatingText,
    parseRating: parseRating,
    inferAxis: inferAxis,
    scoreRating: scoreRating,
    summarizeRow: summarizeRow,
    solveColumnOrder: solveColumnOrder,
    sortRowEntries: sortRowEntries,
    formatDirection: formatDirection,
    _private: {
      buildLossMatrix: buildLossMatrix,
      orderLoss: orderLoss,
      orientedScore: orientedScore
    }
  };
});

(function initContentScript() {
  "use strict";

  var Core = (typeof globalThis !== "undefined" && globalThis.WikiPredictionSorterCore)
    || window.WikiPredictionSorterCore;

  if (!Core) {
    return;
  }

  var ENHANCED = "wpsbpEnhanced";
  var COLUMN_ID = "wpsbpColId";
  var AUTO_DIRECTION_KEY = "wpsbp:autoDirection";

  enhanceAllTables();

  function enhanceAllTables() {
    Array.from(document.querySelectorAll("table.wikitable")).forEach(function enhance(table) {
      if (table.dataset[ENHANCED]) {
        return;
      }

      var state = analyzeTable(table);

      if (!state) {
        return;
      }

      table.dataset[ENHANCED] = "true";
      table.classList.add("wpsbp-table");
      installControls(state);
    });
  }

  function analyzeTable(table) {
    var grid = buildGrid(table);
    var rows = Array.from(table.rows);
    var rowScores = rows.map(function scoreRow(row, rowIndex) {
      return {
        row: row,
        rowIndex: rowIndex,
        ratingsByColumn: collectRatingsForRow(grid[rowIndex] || [])
      };
    });
    var dataRows = rowScores.filter(function hasEnoughRatings(rowScore) {
      return Object.keys(rowScore.ratingsByColumn).length >= 2;
    });

    if (dataRows.length < 3) {
      return null;
    }

    var columnCounts = {};

    dataRows.forEach(function countColumns(rowScore) {
      Object.keys(rowScore.ratingsByColumn).forEach(function count(columnIndex) {
        columnCounts[columnIndex] = (columnCounts[columnIndex] || 0) + 1;
      });
    });

    var minimumColumnRows = Math.max(3, Math.ceil(dataRows.length * 0.2));
    var ratingColumnIndexes = Object.keys(columnCounts)
      .map(Number)
      .filter(function enoughRows(columnIndex) {
        return columnCounts[columnIndex] >= minimumColumnRows;
      })
      .sort(function compareNumbers(a, b) {
        return a - b;
      });

    if (ratingColumnIndexes.length < 2) {
      return null;
    }

    var axisObservations = [];

    dataRows.forEach(function collectAxisObservations(rowScore) {
      ratingColumnIndexes.forEach(function collect(columnIndex) {
        var rating = rowScore.ratingsByColumn[columnIndex];

        if (rating) {
          axisObservations.push({
            rating: rating,
            colorHint: rating.colorHint
          });
        }
      });
    });

    var axis = Core.inferAxis(axisObservations);

    if (!axis) {
      return null;
    }

    var dataRowIndexes = dataRows
      .filter(function rowHasRatingColumns(rowScore) {
        var count = ratingColumnIndexes.filter(function hasScore(columnIndex) {
          return Number.isFinite(Core.scoreRating(rowScore.ratingsByColumn[columnIndex], axis));
        }).length;

        return count >= 2;
      })
      .map(function mapIndex(rowScore) {
        return rowScore.rowIndex;
      });

    if (dataRowIndexes.length < 3 || !isSingleParentBlock(rows, dataRowIndexes)) {
      return null;
    }

    var ratingColumnIds = ratingColumnIndexes.map(function makeColumnId(columnIndex) {
      return "col-" + columnIndex;
    });
    var columnIdByIndex = {};

    ratingColumnIndexes.forEach(function mapColumnId(columnIndex, index) {
      columnIdByIndex[columnIndex] = ratingColumnIds[index];
    });

    annotateRatingCells(grid, ratingColumnIndexes, columnIdByIndex);

    var dataEntries = dataRowIndexes.map(function makeEntry(rowIndex, originalIndex) {
      var values = {};

      ratingColumnIndexes.forEach(function collect(columnIndex) {
        var score = Core.scoreRating(rowScores[rowIndex].ratingsByColumn[columnIndex], axis);

        if (Number.isFinite(score)) {
          values[columnIdByIndex[columnIndex]] = score;
        }
      });

      return {
        row: rows[rowIndex],
        rowIndex: rowIndex,
        originalIndex: originalIndex,
        values: values
      };
    });

    var firstDataRow = rows[dataRowIndexes[0]];
    var lastDataRow = rows[dataRowIndexes[dataRowIndexes.length - 1]];

    return {
      table: table,
      dataEntries: dataEntries,
      originalDataOrder: dataEntries.slice(),
      dataParent: firstDataRow.parentNode,
      afterDataAnchor: lastDataRow.nextSibling,
      ratingColumnIds: ratingColumnIds,
      originalColumnOrder: ratingColumnIds.slice(),
      currentColumnOrder: ratingColumnIds.slice(),
      axis: axis,
      columnLabels: collectColumnLabels(grid, dataRowIndexes[0], ratingColumnIndexes, columnIdByIndex)
    };
  }

  function buildGrid(table) {
    var grid = [];
    var rows = Array.from(table.rows);

    rows.forEach(function placeRow(row, rowIndex) {
      grid[rowIndex] = grid[rowIndex] || [];

      Array.from(row.cells).forEach(function placeCell(cell) {
        var columnIndex = 0;

        while (grid[rowIndex][columnIndex]) {
          columnIndex += 1;
        }

        var rowSpan = Math.max(1, cell.rowSpan || 1);
        var colSpan = Math.max(1, cell.colSpan || 1);
        var entry = {
          cell: cell,
          row: row,
          rowIndex: rowIndex,
          startColumn: columnIndex,
          endColumn: columnIndex + colSpan - 1,
          rowSpan: rowSpan,
          colSpan: colSpan
        };

        for (var r = rowIndex; r < rowIndex + rowSpan; r += 1) {
          grid[r] = grid[r] || [];

          for (var c = columnIndex; c < columnIndex + colSpan; c += 1) {
            grid[r][c] = entry;
          }
        }
      });
    });

    return grid;
  }

  function collectRatingsForRow(gridRow) {
    var ratingsByColumn = {};
    var seen = new Set();

    gridRow.forEach(function collect(entry, columnIndex) {
      if (!entry || seen.has(entry.cell) || entry.colSpan !== 1 || entry.rowSpan !== 1) {
        return;
      }

      seen.add(entry.cell);

      var parsed = Core.parseRating(getCellText(entry.cell));

      if (!parsed) {
        return;
      }

      parsed.colorHint = getCellColorHint(entry.cell);
      ratingsByColumn[columnIndex] = parsed;
    });

    return ratingsByColumn;
  }

  function annotateRatingCells(grid, ratingColumnIndexes, columnIdByIndex) {
    var ratingColumns = new Set(ratingColumnIndexes);

    grid.forEach(function annotateRow(gridRow) {
      var seen = new Set();

      gridRow.forEach(function annotate(entry, columnIndex) {
        if (!entry || seen.has(entry.cell) || entry.colSpan !== 1 || !ratingColumns.has(columnIndex)) {
          return;
        }

        seen.add(entry.cell);
        entry.cell.dataset[COLUMN_ID] = columnIdByIndex[columnIndex];
      });
    });
  }

  function collectColumnLabels(grid, firstDataRowIndex, ratingColumnIndexes, columnIdByIndex) {
    var labels = {};

    ratingColumnIndexes.forEach(function findLabel(columnIndex) {
      var label = "";

      for (var rowIndex = 0; rowIndex < firstDataRowIndex; rowIndex += 1) {
        var entry = grid[rowIndex] && grid[rowIndex][columnIndex];

        if (!entry || entry.colSpan !== 1 || !/^(TH|TD)$/.test(entry.cell.tagName)) {
          continue;
        }

        var candidate = cleanLabel(getCellText(entry.cell));

        if (candidate) {
          label = candidate;
        }
      }

      labels[columnIdByIndex[columnIndex]] = label || ("Column " + (columnIndex + 1));
    });

    return labels;
  }

  function cleanLabel(text) {
    return String(text || "")
      .replace(/\[[^\]]*\]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function isSingleParentBlock(rows, dataRowIndexes) {
    var firstIndex = dataRowIndexes[0];
    var lastIndex = dataRowIndexes[dataRowIndexes.length - 1];
    var parent = rows[firstIndex].parentNode;
    var expected = firstIndex;

    for (var i = 0; i < dataRowIndexes.length; i += 1) {
      if (dataRowIndexes[i] !== expected || rows[dataRowIndexes[i]].parentNode !== parent) {
        return false;
      }

      expected += 1;
    }

    for (var rowIndex = firstIndex; rowIndex <= lastIndex; rowIndex += 1) {
      if (rows[rowIndex].parentNode !== parent) {
        return false;
      }
    }

    return true;
  }

  function installControls(state) {
    var controls = document.createElement("div");
    var status = document.createElement("span");
    var label = document.createElement("span");

    controls.className = "wpsbp-controls";
    label.className = "wpsbp-label";
    label.textContent = "Prediction sorter";
    status.className = "wpsbp-status";
    status.textContent = state.dataEntries.length + " races, " + state.ratingColumnIds.length + " ratings, axis " + Core.formatDirection(Core.DIRECTIONS.D_TO_R, state.axis);

    controls.appendChild(label);
    controls.appendChild(makeButton("Gradient " + Core.formatDirection(Core.DIRECTIONS.D_TO_R, state.axis), "Optimize columns and rows along this rating axis", function click() {
      arrangeGradient(state, Core.DIRECTIONS.D_TO_R, status, true);
    }));
    controls.appendChild(makeButton("Gradient " + Core.formatDirection(Core.DIRECTIONS.R_TO_D, state.axis), "Optimize columns and rows along this rating axis", function click() {
      arrangeGradient(state, Core.DIRECTIONS.R_TO_D, status, true);
    }));
    controls.appendChild(makeButton("Default", "Restore the original table order and turn auto sorting off", function click() {
      clearAutoDirection();
      restoreTable(state);
      status.textContent = "Restored original order; auto sorting off";
    }));
    controls.appendChild(status);

    state.table.parentNode.insertBefore(controls, state.table);

    var autoDirection = getAutoDirection();

    if (autoDirection) {
      window.setTimeout(function autoApply() {
        arrangeGradient(state, autoDirection, status, false);
      }, 0);
    }
  }

  function makeButton(text, title, handler) {
    var button = document.createElement("button");

    button.type = "button";
    button.textContent = text;
    button.title = title;
    button.addEventListener("click", handler);

    return button;
  }

  function arrangeGradient(state, direction, status, remember) {
    if (remember) {
      setAutoDirection(direction);
    }

    var solution = Core.solveColumnOrder(
      state.dataEntries,
      state.ratingColumnIds,
      { direction: direction }
    );

    applyColumnOrder(state, solution.order);
    sortRows(state, direction, solution.order);
    markSorted(
      state,
      status,
      "Auto " + Core.formatDirection(direction, state.axis) + " fit " + Math.round(solution.fit * 100) + "%: " + labelOrder(state, solution.order)
    );
  }

  function sortRows(state, direction, columnOrder) {
    var sortedEntries = Core.sortRowEntries(state.dataEntries, {
      direction: direction,
      columnOrder: columnOrder
    });

    sortedEntries.forEach(function insert(entry) {
      state.dataParent.insertBefore(entry.row, state.afterDataAnchor);
    });

    state.dataEntries = sortedEntries;
  }

  function applyColumnOrder(state, columnOrder) {
    var desired = columnOrder.filter(function keep(columnId) {
      return state.ratingColumnIds.indexOf(columnId) !== -1;
    });
    var targetIds = new Set(state.ratingColumnIds);

    Array.from(state.table.rows).forEach(function reorderRow(row) {
      var cells = Array.from(row.cells);
      var cellsById = new Map();

      cells.forEach(function collect(cell) {
        var columnId = cell.dataset[COLUMN_ID];

        if (targetIds.has(columnId)) {
          cellsById.set(columnId, cell);
        }
      });

      if (cellsById.size < 2 || cellsById.size !== desired.length) {
        return;
      }

      var orderedCells = desired.map(function lookup(columnId) {
        return cellsById.get(columnId);
      });
      var targetOffset = 0;
      var nextCells = cells.map(function mapCell(cell) {
        if (!targetIds.has(cell.dataset[COLUMN_ID])) {
          return cell;
        }

        var nextCell = orderedCells[targetOffset];
        targetOffset += 1;
        return nextCell;
      });

      nextCells.forEach(function append(cell) {
        row.appendChild(cell);
      });
    });

    state.currentColumnOrder = desired;
  }

  function restoreTable(state) {
    applyColumnOrder(state, state.originalColumnOrder);

    state.originalDataOrder.forEach(function restore(entry) {
      state.dataParent.insertBefore(entry.row, state.afterDataAnchor);
    });

    state.dataEntries = state.originalDataOrder.slice();
    state.table.classList.remove("wpsbp-sorted");
  }

  function markSorted(state, status, message) {
    state.table.classList.add("wpsbp-sorted");
    status.textContent = message;
  }

  function labelOrder(state, columnOrder) {
    return columnOrder.map(function label(columnId) {
      return state.columnLabels[columnId] || columnId;
    }).join(" | ");
  }

  function getCellText(cell) {
    return cell.innerText || cell.textContent || "";
  }

  function getCellColorHint(cell) {
    var cellColor = getElementBackgroundColor(cell);

    if (cellColor) {
      return cellColor;
    }

    return Array.from(cell.querySelectorAll ? cell.querySelectorAll("*") : []).reduce(function findColor(found, element) {
      return found || getElementBackgroundColor(element);
    }, null);
  }

  function getElementBackgroundColor(element) {
    if (!element || typeof window.getComputedStyle !== "function") {
      return null;
    }

    try {
      var color = window.getComputedStyle(element).backgroundColor;

      if (isUsefulBackgroundColor(color)) {
        return color;
      }
    } catch (error) {
      return null;
    }

    return null;
  }

  function isUsefulBackgroundColor(color) {
    if (!color || color === "transparent" || color === "rgba(0, 0, 0, 0)") {
      return false;
    }

    return !/^rgba?\(\s*255,\s*255,\s*255(?:,\s*1)?\s*\)$/i.test(color);
  }

  function getAutoDirection() {
    try {
      var direction = window.localStorage.getItem(AUTO_DIRECTION_KEY);

      return direction === Core.DIRECTIONS.D_TO_R || direction === Core.DIRECTIONS.R_TO_D
        ? direction
        : null;
    } catch (error) {
      return null;
    }
  }

  function setAutoDirection(direction) {
    try {
      window.localStorage.setItem(AUTO_DIRECTION_KEY, direction);
    } catch (error) {
      // Sorting still works if browser storage is unavailable.
    }
  }

  function clearAutoDirection() {
    try {
      window.localStorage.removeItem(AUTO_DIRECTION_KEY);
    } catch (error) {
      // Nothing to clear when browser storage is unavailable.
    }
  }
})();
