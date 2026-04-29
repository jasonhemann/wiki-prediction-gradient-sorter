# Wiki Prediction Gradient Sorter

A userscript that adds sorting controls to Wikipedia election prediction tables.

It detects tables with election ratings such as `Solid D`, `Likely R`, `Tossup`, `Tilt D`, and similar labels. The script can:

- Apply a full gradient sort along a detected two-party rating axis, such as `D -> R` or `Labour -> Conservative`.
- Reorder prediction-source columns into the closest left-to-right gradient while also sorting race rows along the same axis.
- Restore the original Wikipedia table order with `Default`.

Clicking either gradient button remembers that direction and automatically applies it on future matching pages. `Default` restores the table and turns auto sorting off.

Current release version: `0.1.0`.

## How The Ordering Works

Ratings are mapped onto a 0-8 scale after the script detects exactly two sides in a prediction table:

| Rating | Score |
| --- | ---: |
| Safe/Solid side A | 0 |
| Likely side A | 1 |
| Lean side A | 2 |
| Tilt side A | 3 |
| Tossup | 4 |
| Tilt side B | 5 |
| Lean side B | 6 |
| Likely side B | 7 |
| Safe/Solid side B | 8 |

If more than two labels appear but the rating-cell colors cluster into two clear party-color families, labels sharing a color family are folded together and displayed as a combined side such as `D/I -> R`. If colors cannot resolve the table to two sides, the table is ignored.

For column ordering, the script treats each row as a vote about which source column should appear farther left. For `side A -> side B`, a row prefers lower-scored cells on the left and higher-scored cells on the right. When rows disagree, the script chooses the column order with the least total inversion loss.

For up to 15 rating columns, that order is exact via dynamic programming. For larger tables, it uses an average-score seed plus local-search insertions. The displayed `fit` percentage is the share of pairwise rating information that the chosen order satisfies, so a lower fit means there is no strict single best ordering and the script is showing the closest compromise.

## Install Locally

Use this path for Tampermonkey, Violentmonkey, Greasemonkey, or another userscript manager.

1. Open your userscript manager dashboard.
2. Create a new script.
3. Paste the contents of `wiki-prediction-gradient-sorter.user.js`.
4. Save it.

Then open a page such as:

https://en.wikipedia.org/wiki/2026_United_States_Senate_elections

The controls appear directly above detected prediction tables.

## Repository Layout

```text
wiki-prediction-gradient-sorter.user.js  # script submitted to Greasy Fork
test/userscript.test.js                  # Node-based smoke tests for the script
PUBLISHING.md                            # GitHub and Greasy Fork release notes
```

## Test

```sh
npm test
```

Run syntax checks too:

```sh
npm run check
```
