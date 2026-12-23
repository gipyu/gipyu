# GIPYU Model Lab

Run a GGUF model locally with the Pro companion in this checkout. If you prefer to try the hosted product, see [Browser Mode](#browser-mode).

## Pro Mode setup

Use Node.js 22.13+, curl and a recent GPU build of [llama.cpp](https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md) with `llama-server` on PATH, Unix sockets and a compatible chat template. Tested on Apple silicon with Metal and llama.cpp build 12110. The server checks for GPU layer offload during loading and reports an error if it cannot verify it.

From the repository root, choose one of these options.

- **Your model** — use a trusted local GGUF chat model that fits in available memory. The model stays on disk.

  ```sh
  npm run models -- --model "/path/to/model.gguf" --port 4673
  ```

  Open [your model on port 4673](http://127.0.0.1:4673/). Stop with Ctrl+C. Each instance serves one model.

- **Sample** — download [Qwen2.5-Coder 1.5B Instruct Q4_K_M](https://huggingface.co/Qwen/Qwen2.5-Coder-1.5B-Instruct-GGUF/blob/main/qwen2.5-coder-1.5b-instruct-q4_k_m.gguf) once (1.12 GB). The downloader verifies the published SHA-256 and stores the file in the ignored `.work/model-lab/weights/` directory. It rechecks existing files.

  ```sh
  npm run model:sample
  npm run models -- --background
  ```

  Open [the sample on port 4672](http://127.0.0.1:4672/). Choose **Extract JSON** and **Run prompt**. The first request loads the model. Check the device, layer count, time to first token and generation speed. Try a different prompt or set system instructions.

The model unloads after five idle minutes. The next request reloads it. Use `--idle 60` at startup for a shorter timeout. For a background instance, use `npm run models -- --status` or `npm run models -- --stop`. Add `--port 4673` to target that port.

## Integrate a prompt

[Local API](http://127.0.0.1:4672/#api) lets you edit JSON, send a request, inspect the response or stream, and copy matching Python, TypeScript, JavaScript or cURL code. Try **List models** first. The [API guide](../docs/api.md) includes runnable [Python](../examples/chat.py) and [TypeScript](../examples/chat.ts) clients. The base URL for the sample is `http://127.0.0.1:4672/v1`. Use the exact loopback address.

- `GET /v1/models` returns the current model ID.
- `POST /v1/chat/completions` accepts that `model` and text `messages` with system, user or assistant roles. Include at least one user message. Optional fields are `temperature`, `top_p`, `max_tokens`, `stream`, `stream_options.include_usage` and `response_format.type` (`text` or `json_object`). Streaming uses server-sent events.
- `GET /runtime` shows model state, idle timeout and device information from the last load.

This is a subset of the Chat Completions API. One request runs at a time per instance. A concurrent request returns 429. Allow for the prompt and answer together in the 4,096-token context window. The API accepts up to 64 KiB per request and 1–1,024 output tokens (default 256). The playground starts at 512. This endpoint supports text inference only. It does not train models, execute generated code, or call tools.

## Catch regressions before changing models

In [Checks](http://127.0.0.1:4672/#checks), use the examples or load up to 12 cases in JSON Lines. Each row has one prompt and one assertion.

```jsonl
{"prompt":"Which HTTP status means Not Found? Give only the number.","contains":"404"}
{"prompt":"Classify 'I was charged twice' as billing or shipping. Reply with one lowercase label.","exact":"billing"}
{"prompt":"Extract the city and quantity from 'Ship 3 boxes to Oslo'. Return JSON with keys city and quantity.","json":{"city":"Oslo","quantity":3}}
```

Text comparisons are case sensitive. `exact` ignores surrounding whitespace. `json` checks the complete object including value types and ignores key order. Truncated responses fail. Checks use temperature zero. Passing these cases only verifies the supplied examples.

Choose **Run checks** and **Download JSON**. Alternatively create a baseline in a terminal, then compare a second model against it. Keep the relevant instance running for each command. Use a fresh path for each output.

```sh
npm run model:check -- --out baseline.json
npm run model:check -- --input baseline.json --port 4673 --out candidate.json
```

Use `--input cases.jsonl` to run a custom suite. Replaying a report reuses the tests, system instructions and output cap. The summary counts previously passing cases that now fail and previously failing cases that now pass. Exit codes are 0 for all passed, 1 for a failed assertion and 2 for a setup or runtime error.

## GPU view

Choose **Enlarge GPU** in the corner of the card to inspect individual components. **See layers** separates the assemblies. Press Escape or select the close button to return. A running job animates the fan in Browser Mode and two counter-rotating fans in Pro Mode. In the enlarged Pro view, drag or use the arrow keys to rotate. Press Home or select **Reset view** to return to the starting angle. Check the GPU layer count in the panel to verify actual offload.

The card reuses one WebGL canvas. It limits resolution during motion and draws one sharper frame when motion stops. On a capable large display, the expanded view can render at 3840 × 2160. Reduced motion or unavailable hardware acceleration leaves a static image.

## Pro Mode boundaries and tests

The server listens on 127.0.0.1 only. No account or API key is required. Other local processes can call this endpoint. Use a trusted computer and keep the service off shared networks. Inference runs offline. Reports include prompts, instructions and replies. Keep private reports outside version control. Review generated code before using it.

Run `npm run test:models` to exercise a simulated model server and the two client examples. See the [test guide](../docs/testing.md) for a hardware check.

## Browser Mode

[Model Lab](https://gipyu.app/lab) opens in Browser Mode. The browser checks for WebGPU hardware before enabling chat. It only requests the inference worker and model artifacts when you submit a prompt. Studio pairing is independent of both modes.

**Auto** checks WebGPU limits and uses a short compute sample when supported. It considers device memory hints, touch devices, data saver and the site’s storage budget. It favors a compatible saved model within the recommended tier. Results stay in this tab. These signals cannot measure free VRAM or guarantee a model will fit.

Choose the model name above the conversation or under **Language model** to change it. The next request uses the new model with the recent chat context.

- **Qwen2.5 Instruct 0.5B** downloads about 291 MB. Pick it for lower memory use.
- **Qwen2.5 Instruct 1.5B** downloads about 882 MB.
- **Phi-4 Mini 3.8B** downloads about 2.18 GB.
- **Qwen3 8B** downloads about 4.63 GB. Browser Mode disables extended thinking and uses a 2,048-token context for this model. Its picker is disabled on phones, devices reporting 4 GB or less, or GPUs with a slow compute sample.

All except 0.5B require shader-f16. The two larger models also require the 1 GiB buffer tier. GPU memory estimates in the picker come from WebLLM’s model catalog. Close GPU-heavy tabs or switch to a smaller model if loading fails.

- **Stop** cancels the running worker. Completed downloads stay in the browser’s Cache Storage when available. Remove an individual model under **Saved models**. If storage fills, remove another saved model and resume.
- **New chat** clears the active thread. Leaving the page discards unsaved conversations. Choose **History** then **Save current chat** to keep a snapshot in this browser’s local storage. You can reopen or delete individual snapshots. There is space for up to 20, subject to browser storage limits.
- **Documents** stay in memory. Attach an unlocked PDF with selectable text (up to 50 pages) or a UTF-8 TXT, MD, CSV, TSV, JSON or LOG file. The limits are 8 MiB and 250,000 characters. For long files the model sees an excerpt selected using keywords from the question. History excludes the file and its name, though a saved reply may quote it. Reattach the document to ask about it after restoring a chat.
- **GPU memory** is released automatically. An idle 8B worker releases after 30 seconds, Phi after 90 seconds, and the two smaller models after five minutes. Hidden tabs release idle large models. Where Web Locks are supported, only one tab holds a large model at once.
- The model receives up to six complete recent turns subject to the context limit. Stopped replies are excluded. The maximum response is 384 tokens for 8B and 512 for other models. Verify important details in generated answers.

Prompts and replies stay in this browser. Chats are temporary by default. Only static assets are requested from the site. Browser Mode does not expose an HTTP API. For integration work choose **Pro Mode**. On a hosted origin this opens the desktop setup guide.

On GPU failure, an unresponsive GPU or sustained UI stalls during large-model inference, the worker is terminated and Auto switches to a lighter compatible model. The tab remembers a lower tier across reloads for 15 minutes. A fully saved replacement can retry once before any output. Otherwise your draft or partial reply stays visible. An interrupted download, a quota error or a deliberate stop does not trigger automatic retry.
