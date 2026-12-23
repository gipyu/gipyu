# Changelog

## 0.1.1

- Follow the [quick start](README.md#quick-start) in English or [Bahasa Indonesia](docs/quickstart.id.md).
- Trace a request from the Python or TypeScript client to llama.cpp, then verify GPU offload with the [hardware check](docs/testing.md#check-a-real-model).
- Try [a model comparison](README.md#model-checks) or generate responsive images from the bundled 1080p sample.

The runtime and public API are unchanged from [v0.1.0](https://github.com/gipyu/gipyu/releases/tag/v0.1.0).

## 0.1.0

The first developer kit includes the Pro companion and selected browser and image modules.

- Run a trusted local GGUF through llama.cpp, inspect offloaded layers, stream completions and unload the model when idle.
- Compare model replies against text and JSON assertions in the Playground or from a terminal.
- Integrate with the local API using Python and TypeScript examples.
- Inspect the WebGPU model selection and fallback rules with reproducible device fixtures.
- Generate responsive image sets, markup and a reusable recipe with the image CLI.

See the [hosted roadmap](https://gipyu.app/roadmap) for the separate web product.
