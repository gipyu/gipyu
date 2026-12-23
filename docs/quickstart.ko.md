# 내 컴퓨터에서 GIPYU 실행하기

[English](../README.md) · [API 안내서](api.md) · [테스트 안내서](testing.md)

채팅만 체험하려면 WebGPU를 지원하는 브라우저에서 [Model Lab](https://gipyu.app/lab?example=portrait)을 여세요. 개발 도구를 설치할 필요가 없습니다. 첫 메시지를 보내기 전에 모델 다운로드 용량을 확인하세요.

## 1. 개발 환경 준비하기

Git, Node.js 22.13 이상, npm을 설치하세요. macOS나 Linux의 터미널에서 POSIX 호환 셸을 열고 다음 명령을 실행하세요.

```sh
git clone https://github.com/gipyu/gipyu.git
cd gipyu
npm ci
```

## 2. 모델 없이 여러 크기의 이미지 만들기

```sh
npm run images -- --input web/public/examples/chip.webp --out .work/chip-kit
```

브라우저에서 `.work/chip-kit/picture.html`을 열어 결과를 확인하세요. 예제 이미지는 네 가지 너비로 변환되며, 너비마다 WebP와 JPEG 파일이 하나씩 생성됩니다. `manifest.json`에는 각 파일의 가로·세로 크기와 바이트 수가 기록됩니다. 다시 실행할 때는 새 출력 폴더를 지정하세요. 자세한 내용은 [이미지 내보내기 안내서](images.md)를 참고하세요.

## 3. 로컬 채팅 서버 시작하기

GPU와 유닉스 도메인 소켓을 지원하는 [llama.cpp](https://github.com/ggml-org/llama.cpp)를 설치하세요. `llama-server`가 있는 폴더를 `PATH`에 추가하고 다음 두 방법 중 하나를 선택하세요.

**내 모델 사용하기** — 예시 경로를 신뢰할 수 있는 곳에서 받은 채팅용 GGUF 파일의 경로로 바꾸세요.

```sh
npm run models -- --model "/path/to/model.gguf" --port 4673
```

**예제 모델 사용하기** — 첫 번째 명령은 curl로 Qwen2.5-Coder 1.5B Q4_K_M 모델(약 1.12 GB)을 다운로드하고 파일의 SHA-256 체크섬을 확인합니다.

```sh
npm run model:sample
npm run models -- --port 4673
```

터미널을 열어 둔 채 [Playground](http://127.0.0.1:4673/)에서 질문을 보내세요. 첫 요청이 들어오면 GPU 메모리에 모델을 불러옵니다.

## 4. GPU 사용 여부 확인하고 API 호출하기

답변을 받은 뒤 `gipyu` 폴더에서 두 번째 터미널을 열고 실행 상태를 확인하세요. [Python 3 예제](../examples/chat.py)는 답변 전체를 한 번에 보여 주고, [TypeScript 예제](../examples/chat.ts)는 텍스트가 생성되는 대로 표시합니다.

```sh
curl --noproxy '*' http://127.0.0.1:4673/runtime
printf '%s\n' 'GPU란 무엇인가요?' | python3 examples/chat.py --port 4673
printf '%s\n' 'GPU란 무엇인가요?' | node --import tsx examples/chat.ts --port 4673
```

`layers`는 GPU에서 실행하는 레이어 수이고 `total`은 모델이 보고한 전체 레이어 수입니다. 두 값이 모두 `29`라면 레이어 29개가 전부 GPU에서 실행된 것입니다.

**개인정보 보호** — 로컬 API는 인증을 요구하지 않아 같은 컴퓨터의 다른 프로세스도 호출할 수 있습니다. 서버 주소를 `127.0.0.1`로 유지하고 외부에 공개하지 마세요. 모델 평가 보고서에는 질문과 답변이 포함되므로 비공개로 보관하세요.

첫 번째 터미널에서 **Ctrl+C**를 누르면 서버가 종료됩니다. Python 3과 curl을 설치한 후 프로젝트 루트에서 `npm test`를 실행하면 모델 가중치 없이 테스트할 수 있습니다.
