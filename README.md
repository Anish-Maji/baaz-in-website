# Baaz website

Hero header followed by a scroll-driven 3D cloud fly-through down onto the city map, built with three.js.

## Run it

Needs [Node.js](https://nodejs.org/). No install step.

```bash
node serve.mjs
```

Then open http://localhost:5173. The page must be served — opening `index.html` directly won't work.

Live reload is built in: saving a `.css` file updates the page instantly, saving anything else reloads it.

## Sections

The site is built section by section from Figma. Each section has one name, used for its id or class in `index.html` and its heading in `style.css`. In the order a visitor sees them:

| # | Section | In the code | Figma frame | What it is |
| --- | --- | --- | --- | --- |
| 1 | Loader | `#loader` | 2361:11 | Logo and white bar while the site loads, then the slit opening |
| 2 | Nav | `.nav` | 2335:43 – 2335:55 | Top bar with logo and menu; hides while scrolling down |
| 3 | Hero | `#hero` | 2335:31 (stats 2373:73) | Looping video with the key stats |
| 4 | Clouds | `#scene` + `#captions` | 2366:122 (captions) | 3D fly-through down to the map, with captions |
| 5 | Map landing | `#landing` | 2363:40 | "India's gig economy is booming" band and scroll-down nudge on the map |
| 6 | Map controls | `#map-controls` | — | Zoom buttons once you land on the map |

Small helpers: the scroll hint (`#hint`) and the progress rail (`#progress`).

**Smart Vehicle page** (`smart-vehicle.html`, styles in `smart-vehicle.css`), a normal scrolling page:

| # | Section | In the code | Figma frame | What it is |
| --- | --- | --- | --- | --- |
| 1 | SV Intro | `.sv-intro` | 2382:93 | Full-width hero video (`assets/smart-vehicle/sv-hero.mp4`) with "India's first commercial 2W"; stays pinned while SV Gallery slides up over it |
| 2 | SV Gallery | `.sv-gallery` | 2382:100 | Card with three thumbnails, main picture, description and three icon buttons |

**Smart Energy page** (`smart-energy.html`, styles in `smart-energy.css`), a normal scrolling page:

| # | Section | In the code | Figma frame | What it is |
| --- | --- | --- | --- | --- |
| 1 | SE Hero | `.se-hero` | 2384:316 | Full-screen hero (video still to be added) with the "Energy in an instant" tab |
| 2 | SE E-Pods | `.se-epods` | 2384:317 | "Baaz E-Pods" heading, three specs and the battery over animated orange lines |
| 3 | SE Pack | `.se-pack` | 2384:349 | Pinned picture; scrolling opens one feature at a time (Cells, BMS, Thermal, IP68, Ergonomics) |

When adding a section, give it a short name (ideally its Figma frame name), use that name for its id or class and its CSS heading, and add a row here.

## Files

| Path | What it is |
| --- | --- |
| `index.html` | Page structure: one block per section (see above) |
| `style.css` | All styling, including the Figma design tokens |
| `main.js` | Scroll system, hero slide-out, cloud layer, map |
| `loader.js` | Intro loader: the bar follows real download progress, then splits open onto the site |
| `nav-scramble.js` | Nav hover effect (letters scramble into orange symbols), shared by every page |
| `text-fx.js` | Text effects shared by every page: words rising into view, and text decoding from orange symbols |
| `doc-page.js` | Shared setup for the normal scrolling pages: nav hover, nav hide-on-scroll, scroll-in text |
| `smart-vehicle.html` / `.css` / `.js` | The Smart Vehicle page |
| `smart-energy.html` / `.css` / `.js` | The Smart Energy page |
| `serve.mjs` | Local server with live reload |
| `assets/` | Hero video, logos, fonts, cloud atlas, map |
| `vendor/` | three.js and the KTX2 / Basis decoder |

## Tweaking

The main numbers live at the top of `main.js` under **SETTINGS**: captions, scroll lengths, cloud layers, map zoom, shadow strength. Add `?p=0.5` to the URL to jump halfway through the clouds.

**The map.** Two maps, stored as KTX2 (compressed GPU textures) in `assets/map/`: the brands map (`map-brands`) shows when you land, and scrolling on fades it into the stations map (`map-stations`); see `MAP_SCROLL_VH` and `MAP_SWAP` in `main.js`. Each comes in two sizes, made from the full-size originals (6834 × 2959 WebP): `-hd` (6832 px, about 3.7 MB) for computers whose GPU takes textures that big, and a 4096 px version (about 1.4 MB) for phones and smaller GPUs. `?p=1` opens on the landed map, `?p=1.5` halfway through the swap, `?p=2` at the end. To re-encode a map, scale it to a height that's a multiple of 4 (6832 × 2956 or 4096 × 1772), then, with [KTX-Software](https://github.com/KhronosGroup/KTX-Software) installed:

```bash
ktx create --format R8G8B8_SRGB --assign-tf srgb --encode basis-lz --clevel 5 --qlevel 255 --generate-mipmap map.png map.ktx2
```

## Fonts

Basement Grotesque and VT323 are in `assets/fonts/`. Stratum2 loads from Adobe Fonts (kit `pco2skk`, linked in `index.html`) and is used in CSS as `stratum-2-web`. The kit only serves the font to domains allowed in its Adobe Fonts project settings, so add the live site's domain there before launch.
