# Which model fits?

[Open Model Lab](https://gipyu.app/lab) · [Selection code](../web/src/lab/recommend.ts) · [Fallback tests](../tests/lab-fallback.test.ts)

## Browser downloads

Start with **Auto**. The browser checks WebGPU features, a short compute sample, memory hints and available storage. The initial transfer depends on which model files are already cached.

| Browser model | Full download | A good first task |
| --- | ---: | --- |
| Qwen2.5 · 0.5B | 291 MB | Short notes |
| Qwen2.5 · 1.5B | 882 MB | Everyday chat and translation |
| Phi-4 Mini · 3.8B | 2.18 GB | Code and step-by-step questions |
| Qwen3 · 8B | 4.63 GB | Longer writing tasks on capable desktops |

The sizes come from the [file manifest](../scripts/browser-info.json). GPU memory also has to hold working buffers and the conversation. A device reporting a large buffer limit may still run out of memory. If a model stalls, close other GPU-heavy tabs and try a smaller one. See [troubleshooting](../SUPPORT.md#model-lab-in-the-browser).

## Replay the selection logic

After [installing the kit](../README.md#quick-start), run the same selection function used by Browser Mode. This example runs offline, uses four example inputs and downloads no weights.

```sh
npm run model:choice
```

The first two cases have the same compute time and memory hint. Change `sharedMemoryLikely` in [the example](../examples/model-choice.ts) to see why a shared-memory device gets a more conservative recommendation. Try a longer `sampleMs` value or turn on `saveData`. For a measurement on your own device, open [Browser Mode](https://gipyu.app/lab).

## Bring a GGUF file

For Python, TypeScript or another local HTTP client, use the [Pro companion](../model-lab/README.md#pro-mode-setup). It reads a GGUF file you select on disk. The browser downloads above use a different format. The optional 1.12 GB Qwen2.5-Coder sample for Pro is a separate download.

Send a prompt, then check [GPU offload](testing.md#check-a-real-model). An idle runtime can still list a configured model.
