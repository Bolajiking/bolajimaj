# bolaji.wiki

The personal site of Bolaji Majiyagbe: work, writing and ideas. It is a static site built with Astro.

## Run it

You need Node.js 24 or later.

| Command | What it does |
| --- | --- |
| `npm ci` | Installs the dependencies. |
| `npm run dev` | Starts a local server at `http://127.0.0.1:4321`. |
| `npm run check` | Checks types, runs the unit tests and confirms the essays are unchanged. |
| `npm run build` | Builds the site into `dist/` and checks the output. |
| `npm run test:e2e` | Builds the site and runs the browser tests. |
| `npm run test:visual` | Compares each page with its saved screenshot. |

Set `PW_CHANNEL=chrome` to run the browser tests in an installed copy of Chrome.

## Add content

1. Create a file in `src/content/work/`, `src/content/writing/` or `src/content/theses/`.
2. Fill in the frontmatter. `src/content.config.ts` lists the required fields.
3. Set `visibility: public` and `draft: false`. Any other value keeps the page off the site.
4. Run `npm run check`, then `npm run build`.

Write every page for a visitor who has no other context.

## Deployment

Vercel builds the site with the settings in `vercel.json`. A push to a branch creates a preview, and a
push to `main` updates bolaji.wiki.

## Checks on the output

- `scripts/check-verbatim-content.mjs` stops the build if the text of an essay changes.
- `scripts/check-public-output.mjs` stops the build if private wording or a local file path appears. To
  add your own terms, list them in `.private-terms`, one per line. Git ignores that file.
- `scripts/check-js-budget.mjs` limits the JavaScript each page loads.
