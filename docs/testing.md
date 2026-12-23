# Testing the developer kit

Use Node.js 22.13+ with npm, Python 3, curl and a POSIX shell. Local tests use loopback sockets and temporary files in `.work/`. The CI suite needs no GPU, model weights, login or API key.

```sh
npm ci
npm run format:check
npm test
```

| Command | What it checks |
| --- | --- |
| `npm run check` | Strict TypeScript checks for the modules, examples and tests |
| `npm run test:unit` | GPU recommendations and fallback, document budgets, dimensions, guide links, model choices, badge metadata and actual Sharp exports |
| `npm run test:models` | The HTTP companion, browser assets, chat fixtures, SSE framing, cancellation, assertions and both clients |

The [server smoke test](../model-lab/server.test.mjs) uses a tiny file containing only a GGUF header. This exercises discovery and assembles the 3D bundle without requesting inference. Separate tests use a local mock to verify streaming and non-streaming replies.

## Check a real model

Install [llama.cpp with GPU support](https://github.com/ggml-org/llama.cpp), then run the companion with a trusted, compatible GGUF file.

```sh
npm run models -- --model "/path/to/model.gguf" --port 4673
```

In a second terminal, run these commands from the same checkout.

```sh
printf '%s\n' 'Name one primary color.' | python3 examples/chat.py --port 4673
printf '%s\n' 'Name one primary color.' | node --import tsx examples/chat.ts --port 4673
curl --noproxy '*' http://127.0.0.1:4673/runtime
```

Check that both clients complete and that the reported GPU layer count is positive. Inspect the [Playground](http://127.0.0.1:4673/) and test Stop during a longer response. A failed offload or a different answer from a particular model is separate from the fixture results. Press Ctrl+C in the first terminal to close the companion.

## Check a responsive export

```sh
npm run images -- --input web/public/examples/chip.webp --out .work/inspect
```

Choose a new output directory on each run. Open `.work/inspect/picture.html`. Check that each referenced output exists and the manifest records both WebP and JPEG at four widths for this sample.
