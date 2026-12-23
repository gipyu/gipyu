# Responsive images

Export a single photo in several sizes and use the resulting `<picture>` in a website. Try the [browser editor](https://gipyu.app/export?tool=web) first. Its ZIP includes a recipe that can drive a directory build.

## Run an export

From the repository root, install dependencies with `npm ci` if needed. The CLI uses Sharp locally. It works without a browser, a running GPU host or a pairing session.

```sh
npm run images -- --input web/public/examples/chip.webp --out .work/chip-kit
```

Open `.work/chip-kit/picture.html` to inspect the output. The 1920 × 1080 sample produces 480, 768, 1280 and 1920 px versions. Each has a WebP and a JPEG fallback. Images with transparent pixels receive a PNG fallback.

1. Copy the generated images and the markup in `picture.html` into the site. Paths in the snippet are relative to the containing document. When moving the images to a separate directory, update `src` and both `srcset` lists.
2. Set `alt` for the image's role on the page. The default empty value is appropriate for decorative images. Review each caption individually after a batch.
3. Match `sizes` to the layout. For a full-width image capped at 960 CSS pixels, try `(max-width: 960px) 100vw, 960px`. The browser uses this hint to select a source. Keep the intrinsic width and height to reserve space.

## Reuse a recipe

Pass `recipe.json` from either a browser kit or a prior CLI run. Every output directory must be new.

```sh
npm run images -- --input web/public/examples/chip.webp --out .work/second-kit --recipe .work/chip-kit/recipe.json
npm run images -- --input ./photos --out .work/gallery --recipe .work/chip-kit/recipe.json
```

The following recipe supplies the defaults.

```json
{ "widths": [480, 768, 1280, 1920], "quality": 82, "alt": "", "sizes": "100vw" }
```

- Request one to six integer widths from 32 to 3840 pixels. The exporter caps widths at the oriented source width, removes duplicates and sorts the result. It preserves proportions and rounds to whole pixels. A 700 px source with the default recipe yields 480 and 700 px versions.
- Use quality 40–95 for WebP and JPEG. PNG fallbacks are lossless. Browser and Sharp encoders can produce different bytes at the same setting.
- Supply both `alt` and a nonempty `sizes` string, each up to 2048 characters. Use a JSON file up to 64 KiB.
- Use still JPEG, PNG or WebP files up to 32 MiB, 40 MP and 12,000 px per side. The CLI reads direct files in an input directory and skips nested folders, links and unrelated extensions.

For the browser selection algorithm and layout hints, see [Serve responsive images](https://web.dev/articles/serve-responsive-images).

## Check a build

Each kit includes `manifest.json` with the oriented source dimensions, a transparency flag and a `files` array of image names, formats, widths, heights and measured byte sizes. Use this file to check a page's image budget or integrate the outputs into a template.

The CLI creates one subfolder per image for directory input. It normalizes names for URLs and adds numeric suffixes on collisions. Use `npm run --silent images -- …` for one JSON line per completed kit and a final count. Check the exit status before publishing. Any failure exits nonzero, and completed files remain available for inspection. Choose a fresh output folder for a retry.
