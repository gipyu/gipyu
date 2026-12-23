# GIPYU support

[Search issues](https://github.com/gipyu/gipyu/issues?q=is%3Aissue) · [Report a bug](https://github.com/gipyu/gipyu/issues/new?template=bug_report.md) · [Request a feature](https://github.com/gipyu/gipyu/issues/new?template=feature_request.md)

**Security or privacy concern?** Follow the [private reporting guide](SECURITY.md) before posting anything publicly.

## Model Lab in the browser

[Browser Mode](https://gipyu.app/lab) runs in the tab. It requires WebGPU and downloads a model on the first prompt. For an HTTP API, [start the Pro companion](model-lab/README.md#pro-mode-setup) on your computer.

- **Chat is disabled.** Check whether the browser can access a WebGPU adapter on this device. A model download alone cannot enable WebGPU.
- **A larger model fails or Auto switches models.** Close other GPU-heavy tabs and try Qwen2.5 Instruct 0.5B (about 291 MB). If storage is full, remove an unused download under **Saved models**. [Check model requirements](model-lab/README.md#browser-mode).
- **A restored chat lost its document.** Attach the file again. Saved replies can quote the document even though history excludes the attachment.

## Local API

The companion defaults to port `4672`. The [quick start](README.md#quick-start) selects `4673`. Use the port printed at startup in your browser, client and checks.

From a second terminal, try these [discovery checks](model-lab/server.test.mjs) with the companion running on `4673`.

```sh
curl --noproxy '*' http://127.0.0.1:4673/v1/models
curl --noproxy '*' http://127.0.0.1:4673/runtime
```

| Symptom | Next step |
| --- | --- |
| Missing sample | Run `npm run model:sample` from the repo root with curl installed and space for the 1.12 GB download. The [downloader](model-lab/sample.mjs) checks the file before use. |
| Port in use | Choose a free port with `--port` and update both commands above. |
| Model ID appears but the runtime is idle | Discovery reads the model ID without loading weights. [Send a test prompt](docs/testing.md#check-a-real-model), then check `layers` and `total` in `/runtime`. |
| GPU offload fails | Check that a GPU build of `llama-server` with Unix socket support is on your PATH. Try a smaller trusted GGUF. |
| HTTP 403 or 429 | For 403, open the Playground at the exact `127.0.0.1` address printed at startup. For 429, wait for the current request to finish or stop your own job. [Other status codes](docs/api.md#diagnose-a-failed-request). |

Keep the companion on loopback. Other processes on this computer can call it without a password.

## Image exports

**Destination exists** means the CLI protected an earlier export. Pick an unused folder with `--out .work/next-kit`. Open `picture.html` there and check `manifest.json` for the sizes and formats. The [image CLI](docs/images.md) runs independently of Model Lab.

## What to include in a report

Give the page or command, OS, relevant versions, what you expected and what happened. Reproduce with a made-up prompt or the [bundled image](web/public/examples/chip.webp). Leave out personal files, private prompts, raw logs, local paths, pairing codes and QR images.
