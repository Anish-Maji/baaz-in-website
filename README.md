# Baaz website

Hero header followed by a scroll-driven 3D cloud fly-through down onto the city map, built with three.js.

## Run it

Needs [Node.js](https://nodejs.org/). No install step.

```bash
node serve.mjs
```

Then open http://localhost:5173. The page must be served — opening `index.html` directly won't work.

Live reload is built in: saving a `.css` file updates the page instantly, saving anything else reloads it.

## Files

| Path | What it is |
| --- | --- |
| `index.html` | Page structure: nav, hero, cloud canvas |
| `style.css` | All styling, including the Figma design tokens |
| `main.js` | Scroll system, hero slide-out, cloud layer, map |
| `loader.js` | Intro loader: the bar follows real download progress, then splits open onto the site |
| `serve.mjs` | Local server with live reload |
| `assets/` | Hero video, logos, fonts, cloud atlas, map |
| `vendor/` | three.js and the KTX2 / Basis decoder |

## Tweaking

The main numbers live at the top of `main.js` under **SETTINGS**: captions, scroll lengths, cloud layers, map zoom, shadow strength. Add `?p=0.5` to the URL to jump halfway through the clouds.

## Fonts

Basement Grotesque and VT323 are in `assets/fonts/`. Stratum2 loads from Adobe Fonts (kit `pco2skk`, linked in `index.html`) and is used in CSS as `stratum-2-web`. The kit only serves the font to domains allowed in its Adobe Fonts project settings, so add the live site's domain there before launch.
