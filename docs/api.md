# Local chat API

Use GIPYU Pro to run a text model in a local application. The companion implements a subset of OpenAI-style Chat Completions. Browser Mode runs in a tab and has no HTTP API.

## First request

Follow the [Pro setup](../model-lab/README.md#pro-mode-setup) to start the companion with a trusted GGUF or the sample. For the sample, run the following commands in the repository root after installing dependencies and a GPU-enabled `llama-server`.

```sh
npm run model:sample
npm run models -- --background
curl -sS --noproxy '*' http://127.0.0.1:4672/v1/models
```

Model discovery reads the configured ID without loading weights onto the GPU. The first generation loads the model. By default the companion releases the model after five idle minutes. To stop the background service, run `npm run models -- --stop`.

Open [Local API](http://127.0.0.1:4672/#api). Select **List models** and send the request. Switch to **Chat completion** to edit the request JSON. **Use Playground prompt** replaces your draft with the current Playground prompt, system instructions and settings. Changing tabs preserves manual edits until you replace the draft or reload.

**Send request** runs the request on this computer. In the editor, press Ctrl+Enter or ⌘+Enter to send. Inspect the HTTP status, elapsed time and response. **Stream events** requests incremental output and usage. **Stop** cancels the request and leaves any partial events visible. Copy a ready-to-run cURL, Python, TypeScript or JavaScript example under **Run in code**. It includes your request text.

## Use it from a program

Both examples discover the model ID, read the question from standard input and use the same machine’s loopback interface. Run either command from the repository root.

```sh
printf '%s\n' 'Name a planet with rings.' | python3 examples/chat.py
printf '%s\n' 'Name a planet with rings.' | npx tsx examples/chat.ts
```

- [Python](../examples/chat.py) uses the standard library and returns the completed answer.
- [TypeScript](../examples/chat.ts) prints arriving text, handles partial UTF-8 chunks and checks that the stream finished.
- For a model started on another port, append `--port 4673` to the relevant client command. Only the port can change.

Use a trusted computer. The companion binds to `127.0.0.1` and has no API key. Other processes on the same computer can call it. Keep it off public interfaces, tunnels and shared networks. Browser requests must be same-origin. Use the built-in console or call the API from a local process. Keep private requests and generated output out of shell history, repositories and shared screenshots.

## Endpoints

Use the exact origin `http://127.0.0.1:4672` for the sample. No credentials are needed.

| Method and path             | Result                                                                   |
| --------------------------- | ------------------------------------------------------------------------ |
| `GET /v1/models`            | One configured model in `data[0].id`                                     |
| `GET /runtime`              | Load phase, busy state, context, idle timeout and last known GPU details |
| `POST /v1/chat/completions` | One response or a stream of events                                       |

Send uncompressed UTF-8 JSON with `Content-Type: application/json`. The maximum body size is 64 KiB. The 4,096-token model context must accommodate the prompt, chat template and answer together. Each request supplies its own conversation. The sample model accepts this body.

```json
{
  "model": "qwen2.5-coder-1.5b-instruct-q4_k_m",
  "messages": [
    { "role": "user", "content": "Which HTTP status means Not Found? Give only the number." }
  ],
  "temperature": 0,
  "max_tokens": 16,
  "stream": false
}
```

| Field             | Accepted value                                                                                                                        |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `model`           | Required. Use the exact ID returned by model discovery.                                                                               |
| `messages`        | Required. Include at least one user message. Each item has a `role` of `system`, `user` or `assistant` and nonempty string `content`. |
| `temperature`     | Number from 0 to 2                                                                                                                    |
| `top_p`           | Number from 0 to 1                                                                                                                    |
| `max_tokens`      | Integer from 1 to 1,024. The API default is 256. Playground starts at 512.                                                            |
| `stream`          | Boolean. Defaults to false.                                                                                                           |
| `stream_options`  | Only with streaming. Set `{"include_usage": true}` to request token counts.                                                           |
| `response_format` | Set `{"type": "text"}` or `{"type": "json_object"}`. For JSON, describe the object in the prompt and validate the reply.              |

Extra fields are rejected. This endpoint handles text only. An HTTP 200 indicates transport success. Check the generated answer before relying on it.

## Read the response

For a single JSON response, read `choices[0].message.content`. A `finish_reason` of `length` means the answer hit the limit. Raise `max_tokens` within the allowed range or shorten the input. Usage and timing fields depend on the local runtime.

For streaming, set `"stream": true`. The companion emits one `data:` line per server-sent event with a blank line between events. Network chunks can split an event or a character. Only append `choices[0].delta.content` when present. A usage event can have an empty `choices` array. A typical abbreviated sequence looks like this.

```text
data: {"choices":[{"delta":{"content":"404"}}]}

data: {"choices":[{"delta":{},"finish_reason":"stop"}]}

data: [DONE]
```

An error event can arrive after HTTP 200. Check `error.message` in each event and treat a stream that ends without `[DONE]` as incomplete. Closing the request cancels inference. The model can stay loaded until the idle timer expires.

## Diagnose a failed request

Read `error.message` for the local service’s description. There is one active generation per instance.

| Status        | What to check                                                    |
| ------------- | ---------------------------------------------------------------- |
| 400           | Request fields, allowed ranges and context budget                |
| 403           | Exact loopback host, port and same-origin browser access         |
| 404           | Endpoint path and discovered model ID                            |
| 408, 413, 415 | Body transfer time, size and JSON content type                   |
| 429           | Wait for the active job to finish or stop your own job           |
| 502, 503      | Check the runtime panel, GGUF compatibility and GPU availability |
| 504           | The model exceeded the three-minute response deadline            |

## Verify locally

`npm run test:models` exercises the client examples, API, streamed responses and local server against offline fixtures. See [testing](testing.md) to run a real inference check.
