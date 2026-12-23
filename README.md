<p align="center">
  <a href="https://gipyu.app/"><img src="docs/brand/gipyu.webp" width="100%" alt="GIPYU" /></a>
</p>

<h1 align="center">GIPYU Developer Kit</h1>

<p align="center">
  Run a GGUF model on your GPU. Stream replies and check for regressions before switching models.
</p>

<p align="center">
  <a href="#quick-start"><strong>Quick start</strong></a> ·
  <a href="#local-api">Local API</a> ·
  <a href="#model-checks">Checks</a> ·
  <a href="#image-cli">Image CLI</a> ·
  <a href="#live-demos">Live demos</a>
</p>

## Quick start

Install **Node.js 22.13+** and npm. For chat, install a GPU build of [llama.cpp](https://github.com/ggml-org/llama.cpp) with Unix socket support. Make sure `llama-server` is on your `PATH`.

```sh
git clone https://github.com/gipyu/gipyu.git
cd gipyu
npm ci
```

Point the companion at a trusted GGUF chat model, or try the [image CLI](#image-cli) without a model.

```sh
npm run models -- --model "/path/to/model.gguf" --port 4673
```

<details>
<summary>Need a model? Try Qwen2.5-Coder 1.5B (1.12 GB)</summary>

Run these commands instead of supplying a model path. The downloader uses curl and verifies the file’s SHA-256 checksum.

```sh
npm run model:sample
npm run models -- --port 4673
```

</details>

Open the [Playground](http://127.0.0.1:4673/) or send a prompt from a second terminal in the same directory.

```sh
printf '%s\n' 'What is a GPU kernel?' | python3 examples/chat.py --port 4673
curl http://127.0.0.1:4673/runtime
```

After the first reply, compare `layers` with `total` to see how much of the model ran on the GPU. The [runtime](model-lab/runtime.mjs) rejects a model load if it cannot verify GPU offload. Leave the companion running for the examples below. Press Ctrl+C to stop it.

## Local API

```text
Playground ─┐
Python ─────┼─ HTTP ── GIPYU ── Unix socket ── llama-server ── GPU
TypeScript ─┘
```

The [Python client](examples/chat.py) returns a complete reply. The [TypeScript client](examples/chat.ts) streams text as it arrives. Both read the active model ID from `GET /v1/models` and send the prompt to `POST /v1/chat/completions`.

```sh
printf '%s\n' 'Explain texture filtering in one sentence.' | node --import tsx examples/chat.ts --port 4673
```

Each instance serves one request at a time. Other processes on the same computer can call the API without credentials. Keep the companion bound to `127.0.0.1`. See the [API reference](docs/api.md) for the supported fields and limits.

## Model checks

Will a smaller model still classify “I was charged twice” as a billing issue? Run the [three built-in cases](model-lab/public/checks.js), then replay them when you switch models.

```sh
npm run model:check -- --port 4673 --out baseline.json
# Restart the companion with the second model before continuing.
npm run model:check -- --port 4673 --input baseline.json
```

The summary counts regressions and improvements. Keep reports private because they contain prompts and replies. See [Model Lab](model-lab/README.md) for custom assertions.

## Image CLI

Build a responsive image set from the bundled 1080p photo. The CLI uses Sharp locally and only needs the dependencies from `npm ci`.

```sh
npm run images -- --input web/public/examples/chip.webp --out .work/chip-kit
```

Open `.work/chip-kit/picture.html` to inspect the markup. Its `manifest.json` lists the dimensions and byte size of each WebP and JPEG. Use a new output directory for each run. [Reuse a recipe across photos →](docs/images.md)

## Live demos

The [GIPYU website](https://gipyu.app/) hosts these demos separately. The kit includes the local companion, browser utilities and image CLI.

<p align="center">
  <a href="https://x.com/usegipyu/status/2135594985395196412"><picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/brand/paired.webp" /><img src="docs/brand/hotspot.webp" width="100%" alt="A phone sends a 1080p photo to a paired computer for 4× upscaling and receives an 8K PNG." /></picture></a>
</p>

<p align="center">
  <strong>One GPU, two screens.</strong> &nbsp; 1080p photo → 8K PNG &nbsp; · &nbsp; <a href="https://x.com/usegipyu/status/2135594985395196412">Watch the demo</a>
</p>

- **[GPU Hotspot](https://gipyu.app/host)** — Pair a phone with a trusted computer on the same Wi-Fi. Match the digits on both screens, then run **Upscale → 4×** on the [1920 × 1080 sample](https://gipyu.app/examples/chip.webp). The computer receives the original file. Check the returned PNG for **7680 × 4320** pixels.
- **[Model Lab](https://gipyu.app/lab?example=portrait)** — Ask a WebGPU model what the photo brief says about the background. Open [Selective Color](https://gipyu.app/studio?app=spot&sample=1) to keep the jacket red against a monochrome background.

## Development

Run `npm test` to check types, browser model selection, image exports and API behavior without downloading weights. Explore the [WebGPU selection policy](web/src/lab/recommend.ts) and [fallback tests](tests/lab-fallback.test.ts) to see how a browser can pick a smaller model after a GPU failure.

[Architecture](docs/architecture.md) · [Testing](docs/testing.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md)
