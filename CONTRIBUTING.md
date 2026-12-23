# Contributing to GIPYU

Start with a reproducible problem or one small improvement. For security concerns, [report privately](SECURITY.md).

1. Check the [architecture](docs/architecture.md) for the module that owns the behavior.
2. Run `npm ci`. Add a focused test that shows the current problem. Use synthetic documents, generated test images or mock responses.
3. Keep changes focused. Update the relevant guide and client examples if the API changes.
4. Run `npm run format:check` and `npm test`. For an inference or UI change, include the device and runtime versions you actually tested. See the [testing guide](docs/testing.md).
5. Explain the user-visible result and any untested cases in your pull request. Avoid local paths, raw logs, model weights, private prompts, generated reports and unrelated files.

For ideas, read the [hosted roadmap](https://gipyu.app/roadmap) and describe the task you want to complete. The developer kit has its own release scope.

## Before sending a change

- Read the [community guidelines](CODE_OF_CONDUCT.md) and [license scope](THIRD_PARTY.md#scope-of-the-developer-kit-license).
- For documentation, check links and run the examples. When a command changes, update each [translated quick start](README.md#quick-start) that uses it.
- For model selection, include a small device fixture and its expected choice. Do not attach real chat history, saved model files or device identifiers.
- Prefer the [support guide](SUPPORT.md) for setup problems and the [private reporting process](SECURITY.md) for security issues.
