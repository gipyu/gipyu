# Third-party materials

## Dependencies

[package-lock.json](package-lock.json) records dependency versions, provenance and license identifiers. Run `npm ls --all` after installation to inspect the dependency tree. Keep applicable notices when you redistribute code or compiled assets.

- [Three.js](https://github.com/mrdoob/three.js) renders the companion’s device view. [Vite](https://github.com/vitejs/vite) builds that JavaScript bundle in memory.
- [Sharp](https://github.com/lovell/sharp) processes images for the command line. Its native dependencies include [libvips](https://github.com/libvips/libvips).
- [PDF.js](https://github.com/mozilla/pdf.js) supplies a parser and worker for browser integrations. The companion accepts text prompts only.

## Optional models

The companion uses a separately installed [llama.cpp](https://github.com/ggml-org/llama.cpp) server. The optional downloader obtains [Qwen2.5-Coder 1.5B Instruct GGUF](https://huggingface.co/Qwen/Qwen2.5-Coder-1.5B-Instruct-GGUF) from Hugging Face on request. Review the upstream model card and license before use. No model weights are distributed in this repository.

## Typefaces

GIPYU serves Latin WOFF2 files locally. Each family includes its own copy of the SIL Open Font License 1.1 in the same directory.

| Family and license | Faces | Fontsource package |
| --- | --- | --- |
| [Source Serif 4](web/public/fonts/source-serif-4/OFL.txt) | Regular, 400 | [@fontsource/source-serif-4 5.3.2](https://www.npmjs.com/package/@fontsource/source-serif-4/v/5.3.2) |
| [Hanken Grotesk](web/public/fonts/hanken-grotesk/OFL.txt) | Variable weight, upright | [@fontsource-variable/hanken-grotesk 5.3.1](https://www.npmjs.com/package/@fontsource-variable/hanken-grotesk/v/5.3.1) |
| [DM Mono](web/public/fonts/dm-mono/OFL.txt) | Regular, 400 | [@fontsource/dm-mono 5.3.1](https://www.npmjs.com/package/@fontsource/dm-mono/v/5.3.1) |

## Project media

The chip sample is a 1920 × 1080 crop of a custom Blender render. The GPU visualization and metal logo are GIPYU brand assets. The README demonstration uses project renders and edited screen captures. Its portrait example was generated for GIPYU with ImageGen. Third-party works remain subject to their respective licenses.

## Scope of the Developer Kit license

The [MIT license](LICENSE) applies to original GIPYU source code, examples, tests and written documentation in this kit. It does not grant trademark rights or cover the GIPYU name, logos, artwork, product renders, sample imagery or demo footage. Project media includes the files under `docs/brand/`, `web/public/identity/`, `web/public/hardware/`, `web/public/examples/` and the GPU illustration in `model-lab/public/`. These materials remain with their respective rights holders. Replace GIPYU branding and artwork in independently branded distributions unless you have permission to use them.

Third-party libraries, fonts and separately obtained model files retain their own terms. The hosted GIPYU service is separate from the Developer Kit.
