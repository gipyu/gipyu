# How GIPYU runs a prompt

The [local companion](../model-lab/README.md) accepts one inference request at a time. Its HTTP server starts before any model is loaded, so a client can discover the model ID without allocating GPU memory.

```mermaid
sequenceDiagram
    participant C as Playground or API client
    participant S as GIPYU on loopback
    participant R as llama-server
    C->>S: GET /v1/models
    S-->>C: Configured GGUF name
    C->>S: POST /v1/chat/completions
    S->>S: Validate request and reserve the runtime
    opt First use or idle unload
      S->>R: Start worker on a private Unix socket
      R-->>S: Health and offload evidence
    end
    S->>R: Send text messages
    R-->>S: Completion or event stream
    S-->>C: Response with the requested format
    S->>S: Release runtime and schedule idle unload
```

## Follow a request

1. [server.mjs](../model-lab/server.mjs) binds to IPv4 loopback. It checks the host, browser origin, route and method before dispatch. A second generation during a running job receives HTTP 429.
2. [api.mjs](../model-lab/api.mjs) validates a bounded JSON request and handles streaming. The companion implements a [documented subset](api.md) of text chat completions.
3. [runtime.mjs](../model-lab/runtime.mjs) starts the installed llama.cpp server with the selected file. A hardware-load failure is surfaced to the caller. The worker unloads after five idle minutes by default.
4. [client.js](../model-lab/public/client.js) handles partial stream frames. [checks.js](../model-lab/public/checks.js) evaluates assertions. The [benchmark CLI](../model-lab/bench.mjs) uses the same parsing and assertion logic.
5. [viewer.ts](../web/src/stage/viewer.ts) renders the GPU assembly in the Playground. The illustration does not identify the installed graphics card. Read the runtime's layer counts for evidence of model offload.

## Browser components

These source modules are extracted from [Browser Mode](https://gipyu.app/lab). The hosted chat UI and model distribution are separate from this kit.

- [device.ts](../web/src/lab/device.ts) gathers WebGPU limits, storage and memory hints. [sample.ts](../web/src/lab/sample.ts) times a small compute dispatch.
- [recommend.ts](../web/src/lab/recommend.ts) combines those signals with cached files to suggest a model. A buffer limit does not tell you how much VRAM is free. Run [the policy examples](../tests/browser-lab.test.ts) to see how model choices change.
- [document.ts](../web/src/lab/document.ts) budgets a document excerpt for the conversation. PDF parsing uses PDF.js in a browser worker. [runtime.ts](../web/src/lab/runtime.ts) classifies failures and bounds the context for the largest model.

## Image exports

[images.ts](../client/images.ts) inspects a file header and dimensions before decoding. Sharp generates output sizes locally. The [responsive image module](../web/src/exports/responsive.ts) creates HTML, a recipe and file metadata. This command runs independently of the model server. See the [image guide](images.md).
