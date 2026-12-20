# Fonts for the share image

`src/app/opengraph-image.tsx` draws the link-preview card with `next/og`, which
can't read woff2 or variable fonts. These are static TTF instances cut from the
site's own fonts in `public/fonts`:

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
