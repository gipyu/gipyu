# Rode o GIPYU no seu computador

[English](../README.md) · [Referência da API](api.md) · [Guia de testes](testing.md)

Para experimentar o chat sem instalar nada, abra o [Model Lab](https://gipyu.app/lab?example=portrait) em um navegador compatível com WebGPU. Confira o tamanho do modelo antes de enviar a primeira pergunta e iniciar o download.

## 1. Prepare o projeto

Instale o Git, o Node.js 22.13 ou superior e o npm. Abra um terminal com um shell compatível com POSIX, por exemplo no macOS ou no Linux.

```sh
git clone https://github.com/gipyu/gipyu.git
cd gipyu
npm ci
```

Você já pode rodar os testes com `npm test` e [exportar imagens](#exportar-imagens) sem baixar um modelo.

## 2. Inicie o servidor local

Instale uma versão do [llama.cpp](https://github.com/ggml-org/llama.cpp) com suporte à sua GPU e a sockets de domínio Unix. Verifique se o executável `llama-server` está no `PATH`. Escolha uma das opções.

**Modelo próprio.** Substitua o caminho abaixo pelo caminho de um arquivo GGUF de um modelo de chat obtido de uma fonte confiável.

```sh
npm run models -- --model "/path/to/model.gguf" --port 4673
```

**Modelo de exemplo.** O primeiro comando usa o curl para baixar o Qwen2.5-Coder 1.5B Q4_K_M (1,12 GB) e conferir o hash SHA-256 do arquivo.

```sh
npm run model:sample
npm run models -- --port 4673
```

Deixe o terminal aberto e envie uma pergunta pelo [Playground](http://127.0.0.1:4673/). O GIPYU carrega o modelo na primeira solicitação e libera a memória após cinco minutos de inatividade.

## 3. Confira o uso da GPU

Depois de receber a resposta, abra outro terminal na pasta `gipyu`. O exemplo em [Python 3](../examples/chat.py) retorna a resposta completa. O de [TypeScript](../examples/chat.ts) exibe o texto à medida que o modelo o gera.

```sh
curl --noproxy '*' http://127.0.0.1:4673/runtime
printf '%s\n' 'Para que serve uma GPU?' | python3 examples/chat.py --port 4673
printf '%s\n' 'Para que serve uma GPU?' | node --import tsx examples/chat.ts --port 4673
```

Na saída do curl, compare `layers` com `total`. Se ambos forem 29, a GPU executa as 29 camadas do modelo. Cada instância processa uma solicitação de inferência por vez. Se aparecer o erro HTTP 429, aguarde a conclusão da solicitação em andamento.

**Privacidade.** Outros processos no computador podem acessar a API local sem autenticação. Mantenha o servidor em `127.0.0.1` e evite expô-lo à internet. Guarde os relatórios de avaliação em local privado, pois eles contêm perguntas e respostas. Para encerrar o servidor, pressione **Ctrl+C** no primeiro terminal.

## Exportar imagens

Na pasta do projeto, execute o comando abaixo. Ele funciona mesmo com o servidor desligado.

```sh
npm run images -- --input web/public/examples/chip.webp --out .work/chip-kit
```

Abra `.work/chip-kit/picture.html` no navegador. O arquivo `manifest.json` mostra as dimensões e o tamanho em bytes de cada uma das quatro versões em WebP e das quatro em JPEG. Use uma nova pasta de destino a cada exportação. [Como processar uma pasta de imagens](images.md).
