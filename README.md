<p align="center">
  <a href="https://gipyu.app/"><img src="docs/brand/gipyu.webp" width="100%" alt="GIPYU" /></a>
</p>

<h1 align="center">GIPYU Developer Kit</h1>

<p align="center">
  Run GGUF models on your GPU. Stream replies to your app and compare models on the same prompts.
</p>

<p align="center">
  <a href="https://github.com/gipyu/gipyu/actions/workflows/ci.yml"><img alt="Developer Kit CI" src="https://github.com/gipyu/gipyu/actions/workflows/ci.yml/badge.svg?branch=stable" /></a>
</p>

<p align="center">
  <a href="#quick-start"><strong>Quick start</strong></a> ·
  <a href="#local-api">Local API</a> ·
  <a href="#model-checks">Checks</a> ·
  <a href="#image-cli">Image CLI</a> ·
  <a href="#live-demos">Live demos</a> ·
  <a href="docs/quickstart.id.md" lang="id">Bahasa Indonesia</a>
</p>

## Quick start

Use **Node.js 22.13+**, npm and a POSIX shell. The Python example also needs Python 3. You can run the [image CLI](#image-cli) and the [test suite](#development) without model weights.

```sh
git clone https://github.com/gipyu/gipyu.git
cd gipyu
npm ci
```

For chat, install a GPU build of [llama.cpp](https://github.com/ggml-org/llama.cpp) with Unix socket support. Put `llama-server` on your `PATH` and replace the path below with a trusted GGUF chat model.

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
curl --noproxy '*' http://127.0.0.1:4673/runtime
```

Check `layers` against `total` after the first reply. Leave the companion running for the examples below. Press Ctrl+C to stop it.

## How a prompt runs

<p align="center">
  <a href="web/src/stage/viewer.ts"><img src="model-lab/public/pro-card.avif" width="420" alt="The twin-fan GPU illustration in the GIPYU Playground" /></a><br />
  <sub><a href="web/src/stage/viewer.ts">Playground GPU illustration</a> · <a href="docs/architecture.md">Follow a request through the code</a></sub>
</p>

| 01 · Send | 02 · Load | 03 · Reply |
| --- | --- | --- |
| The [companion](model-lab/server.mjs) accepts a prompt on loopback. | The [runtime](model-lab/runtime.mjs) starts llama.cpp on demand and checks GPU offload. | The [API](model-lab/api.mjs) returns a complete answer or streams tokens to the client. |

In a local run with Qwen2.5-Coder 1.5B Q4_K_M, the runtime reported **29 of 29 layers** on the GPU. Both example clients completed a request. Layer counts vary by model and hardware. [Repeat the hardware check](docs/testing.md#check-a-real-model).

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

Each instance handles one generation at a time. Other processes on the same computer can call the API without credentials. Keep the companion bound to `127.0.0.1`. See the [API reference](docs/api.md) for the supported fields and limits.

## Model checks

Will a smaller model still classify “I was charged twice” as a billing issue? Run the [three built-in cases](model-lab/public/checks.js), then replay them when you switch models.

```sh
npm run model:check -- --port 4673 --out baseline.json
# Restart the companion with the second model before continuing.
npm run model:check -- --port 4673 --input baseline.json
```

A previously passing case that now fails counts as a regression. A newly passing case counts as an improvement. Keep reports private because they contain prompts and replies. See [Model Lab](model-lab/README.md) for custom assertions.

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

[CI](https://github.com/gipyu/gipyu/actions/workflows/ci.yml) checks formatting, types, browser model selection, API behavior and image exports. It uses fixtures for inference. The [hardware check](docs/testing.md#check-a-real-model) runs separately.

```sh
npm run format:check
npm test
```

Explore the [WebGPU selection policy](web/src/lab/recommend.ts) and [fallback tests](tests/lab-fallback.test.ts) to see how a browser can pick a smaller model after a GPU failure.

[Architecture](docs/architecture.md) · [Testing](docs/testing.md) · [Changelog](CHANGELOG.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md)
