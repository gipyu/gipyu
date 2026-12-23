# 手元の PC で GIPYU を動かす

[English](../README.md) · [API リファレンス](api.md) · [テストガイド](testing.md)

チャットを試すだけなら、WebGPU 対応ブラウザーで [Model Lab](https://gipyu.app/lab?example=portrait) を開いてください。開発ツールのインストールは不要です。最初のメッセージを送る前に、モデルのダウンロード容量を確認しましょう。

## 1. 開発環境を準備する

Git、Node.js 22.13 以降、npm を用意します。macOS や Linux のターミナルで POSIX 互換のシェルを開き、次のコマンドを実行します。

```sh
git clone https://github.com/gipyu/gipyu.git
cd gipyu
npm ci
```

## 2. モデルなしで画像を書き出す

```sh
npm run images -- --input web/public/examples/chip.webp --out .work/chip-kit
```

`.work/chip-kit/picture.html` をブラウザーで開くと、出力結果を確認できます。サンプル画像から幅の異なる 4 サイズの WebP と JPEG が生成されます。各ファイルの寸法とバイト数は `manifest.json` に記録されます。再実行時には新しい出力先を指定してください。詳しくは[画像の書き出しガイド](images.md)をご覧ください。

## 3. ローカルでチャットを起動する

GPU と Unix ドメインソケットに対応した [llama.cpp](https://github.com/ggml-org/llama.cpp) をインストールし、`llama-server` にパスを通します。次のどちらかを選んでください。

**手元のモデルを使う場合**は、信頼できる配布元から入手したチャット用 GGUF ファイルのパスに置き換えます。

```sh
npm run models -- --model "/path/to/model.gguf" --port 4673
```

**サンプルモデルを使う場合**は、次の 2 行を実行します。最初のコマンドは curl で Qwen2.5-Coder 1.5B Q4_K_M（約 1.12 GB）をダウンロードし、ファイルの SHA-256 を照合します。

```sh
npm run model:sample
npm run models -- --port 4673
```

ターミナルは開いたままにして、[Playground](http://127.0.0.1:4673/) から質問を送ります。最初のリクエストでモデルが GPU に読み込まれます。

## 4. GPU の動作を確認して API を呼び出す

返答が届いたら、`gipyu` ディレクトリでもう一つターミナルを開きます。まず実行状態を確認してください。[Python 3](../examples/chat.py) の例では返答をまとめて受け取り、[TypeScript](../examples/chat.ts) の例では生成中のテキストを順次表示します。

```sh
curl --noproxy '*' http://127.0.0.1:4673/runtime
printf '%s\n' 'GPU とは何ですか？' | python3 examples/chat.py --port 4673
printf '%s\n' 'GPU とは何ですか？' | node --import tsx examples/chat.ts --port 4673
```

`layers` は GPU で実行するレイヤー数、`total` はモデルが報告する総レイヤー数です。どちらも `29` なら、全 29 レイヤーが GPU で実行されています。

**プライバシーに関する注意**　ローカル API には認証がなく、同じ PC の他のプロセスも利用できます。待ち受けアドレスは `127.0.0.1` のままにし、インターネットには公開しないでください。モデル評価レポートには質問と返答が含まれるため、非公開で保管してください。

最初のターミナルで **Ctrl+C** を押すとサービスが停止します。Python 3 と curl があれば、プロジェクトのルートで `npm test` を実行できます。テストにモデルの重みは不要です。
