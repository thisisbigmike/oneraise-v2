# Fonts and logo for the share cards

`src/app/opengraph-image.tsx` and `src/app/campaigns/[slug]/opengraph-image.tsx`
draw the link-preview cards with `next/og`.

`logo.svg` is the logo for dark backgrounds, `brand/oneraise-horizontal-reversed.svg`
without its clear space, so its ring lines up with the text below it.

`next/og` can't read woff2 or variable fonts, so these are static TTF instances
cut from the site's own fonts in `public/fonts`:

| File | Source | Axes |
| --- | --- | --- |
| `fraunces-600.ttf` | `fraunces-latin.woff2` | opsz 72, wght 600, SOFT 0, WONK 1 |
| `inter-400.ttf` | `inter-latin.woff2` | wght 400 |
| `inter-600.ttf` | `inter-latin.woff2` | wght 600 |

To regenerate, with fontTools and brotli installed:

```python
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

font = instantiateVariableFont(TTFont("public/fonts/fraunces-latin.woff2"), {"opsz": 72, "wght": 600, "SOFT": 0, "WONK": 1})
font.flavor = None
font.save("assets/og/fraunces-600.ttf")
```

Fraunces and Inter are both licensed under the SIL Open Font License 1.1.
