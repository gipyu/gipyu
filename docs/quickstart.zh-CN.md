# 在本机运行 GIPYU

[English](../README.md) · [API 参考](api.md) · [测试指南](testing.md)

想先试试对话？用支持 WebGPU 的浏览器打开 [Model Lab](https://gipyu.app/lab?example=portrait)，无需安装开发工具。发送第一条消息前，请先确认模型的下载大小。

## 1. 准备开发环境

安装 Git、Node.js 22.13 或更高版本以及 npm。在 macOS 或 Linux 上打开兼容 POSIX 的终端，运行以下命令。

```sh
git clone https://github.com/gipyu/gipyu.git
cd gipyu
npm ci
```

## 2. 无需模型即可导出多种尺寸的图片

```sh
npm run images -- --input web/public/examples/chip.webp --out .work/chip-kit
```

在浏览器中打开 `.work/chip-kit/picture.html` 查看效果。示例图片会导出四种宽度，每种宽度都有 WebP 和 JPEG 两个版本。`manifest.json` 列出了各文件的尺寸和字节数。每次导出请指定新的目录。详见[图片导出指南](images.md)。

## 3. 启动本地对话服务

安装支持 GPU 和 Unix 域套接字的 [llama.cpp](https://github.com/ggml-org/llama.cpp)，确保能通过 `PATH` 找到 `llama-server`。以下两种方式任选其一。

**使用自己的模型**。把示例路径替换为来自可信来源的 GGUF 对话模型文件路径。

```sh
npm run models -- --model "/path/to/model.gguf" --port 4673
```

**使用示例模型**。第一条命令会用 curl 下载 Qwen2.5-Coder 1.5B Q4_K_M（约 1.12 GB）并校验文件的 SHA-256 摘要。

```sh
npm run model:sample
npm run models -- --port 4673
```

保持终端开启，打开 [Playground](http://127.0.0.1:4673/) 并发送一个问题。第一次请求会将模型加载到 GPU。

## 4. 检查 GPU 使用情况并调用 API

收到回复后，在 `gipyu` 目录中另开一个终端。先查看运行状态，再用 [Python 3](../examples/chat.py) 获取完整回复，或用 [TypeScript](../examples/chat.ts) 流式读取回复。

```sh
curl --noproxy '*' http://127.0.0.1:4673/runtime
printf '%s\n' '什么是 GPU？' | python3 examples/chat.py --port 4673
printf '%s\n' '什么是 GPU？' | node --import tsx examples/chat.ts --port 4673
```

`layers` 表示在 GPU 上运行的层数，`total` 表示模型报告的总层数。若两者均为 `29`，说明这 29 层全部在 GPU 上运行。

**隐私提醒**。本地 API 无需身份验证，同一台计算机上的其他进程也能调用。请只监听 `127.0.0.1`，不要将服务暴露到公网。模型评测报告含有提示词和回复，请勿公开。

在第一个终端按 **Ctrl+C** 停止服务。安装 Python 3 和 curl 后，可在项目根目录运行 `npm test`。测试不需要模型权重。
