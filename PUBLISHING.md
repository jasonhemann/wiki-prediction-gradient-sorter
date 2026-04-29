# Publishing

This repo is structured around one source-of-truth userscript:

```text
wiki-prediction-gradient-sorter.user.js
```

Greasy Fork does not require a special GitHub directory layout. It reads the userscript metadata block and enforces code rules on the submitted script.

## Greasy Fork Checklist

- Keep the primary functionality inside `wiki-prediction-gradient-sorter.user.js`.
- Keep the script readable and unminified.
- Increment `@version` every time the script code changes.
- Do not change `@name` or `@namespace` after publishing unless you intend userscript managers to treat it as a different script.
- Keep `@match` entries limited to pages where the script works.
- Keep `@license` aligned with `LICENSE`.

Useful Greasy Fork docs:

- https://greasyfork.org/en/help/meta-keys
- https://greasyfork.org/en/help/code-rules

## First GitHub Publish

Create a public repo named:

```text
wiki-prediction-gradient-sorter
```

Then push this directory to:

```text
https://github.com/jasonhemann/wiki-prediction-gradient-sorter
```

The userscript metadata already points to that repo with `@homepageURL` and `@supportURL`.

## First Greasy Fork Publish

1. Sign in to Greasy Fork as `jasonhemann`.
2. Create a new script.
3. Paste the full contents of `wiki-prediction-gradient-sorter.user.js`.
4. Use the README summary as the script description.
5. Submit and install once from Greasy Fork to verify the public install path.

## Optional Greasy Fork Sync

After the GitHub repo exists, Greasy Fork can sync from the raw script URL:

```text
https://raw.githubusercontent.com/jasonhemann/wiki-prediction-gradient-sorter/main/wiki-prediction-gradient-sorter.user.js
```

Use the raw URL, not the regular GitHub `blob` page.
