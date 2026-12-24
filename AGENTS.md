# Agent instructions

Orbit Jump is a one-button arcade game: Vite, TypeScript and HTML5 Canvas, with no runtime dependencies.

## Shipping

- Always push all completed changes directly to the `main` branch. Do not leave finished work on a feature branch or in an open pull request.
- Ensure changes build cleanly and deploy automatically to GitHub Pages:
  1. Before pushing, run `npm run build`. It type-checks and bundles, and must finish without errors.
  2. Pushing to `main` runs `.github/workflows/deploy.yml`, which builds and publishes the site.
  3. After pushing, confirm the run passed (`gh run watch`). If it failed, fix it and push again.

## Code map

- `src/game.ts`: simulation and difficulty tuning. Keep it free of DOM, canvas and audio code.
- `src/render.ts`: canvas drawing and visual effects.
- `src/vector-text.ts`: stroke numerals used on the canvas.
- `src/audio.ts`: Web Audio sounds.
- `src/i18n.ts`: all player-facing text, in English and Finnish.
- `src/main.ts`: input, prompts, saved data and the frame loop.

## Constraints

- One input only: click, tap and Space all do the same thing.
- Keep `base: './'` in `vite.config.ts`, since the site is served from a subpath.
- Put player-facing text in `src/i18n.ts`, always in both languages.
- Check changes at both phone and desktop sizes.
