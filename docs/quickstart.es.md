# Ejecuta GIPYU en tu equipo

[English](../README.md) · [Referencia de la API](api.md) · [Guía de pruebas](testing.md)

Para probar el chat sin instalar nada, abre [Model Lab](https://gipyu.app/lab?example=portrait) en un navegador compatible con WebGPU. Revisa el tamaño de la descarga del modelo antes de enviar la primera pregunta.

## 1. Prepara el proyecto

Necesitas Git, Node.js 22.13 o posterior y npm. Usa una terminal con un intérprete de comandos compatible con POSIX, por ejemplo en macOS o Linux.

```sh
git clone https://github.com/gipyu/gipyu.git
cd gipyu
npm ci
```

Puedes ejecutar las pruebas con `npm test` y [exportar imágenes](#exportar-imágenes) sin descargar ningún modelo.

## 2. Inicia el servidor local

Instala una versión de [llama.cpp](https://github.com/ggml-org/llama.cpp) compatible con tu GPU y con sockets de dominio Unix. Asegúrate de que `llama-server` esté en tu `PATH`. Elige una de las dos opciones.

**Modelo propio.** Sustituye la ruta del ejemplo por la de un modelo de chat GGUF de una fuente de confianza.

```sh
npm run models -- --model "/path/to/model.gguf" --port 4673
```

**Modelo de ejemplo.** El primer comando usa curl para descargar Qwen2.5-Coder 1.5B Q4_K_M (1,12 GB) y verificar la suma de comprobación SHA-256 del archivo.

```sh
npm run model:sample
npm run models -- --port 4673
```

Deja abierta la terminal. Envía una pregunta desde el [Playground](http://127.0.0.1:4673/). GIPYU carga el modelo al recibir la primera petición y libera la memoria tras cinco minutos de inactividad.

## 3. Comprueba el uso de la GPU

Tras recibir la respuesta, abre otra terminal en la carpeta `gipyu`. El primer ejemplo devuelve la respuesta completa con [Python 3](../examples/chat.py). El segundo muestra el texto a medida que se genera con [TypeScript](../examples/chat.ts).

```sh
curl --noproxy '*' http://127.0.0.1:4673/runtime
printf '%s\n' '¿Para qué sirve una GPU?' | python3 examples/chat.py --port 4673
printf '%s\n' '¿Para qué sirve una GPU?' | node --import tsx examples/chat.ts --port 4673
```

En la salida de curl, compara `layers` con `total`. Si ambos valen 29, la GPU ejecuta las 29 capas del modelo. Cada instancia procesa una petición de inferencia a la vez. Si recibes un error HTTP 429, espera a que termine la petición en curso.

**Privacidad.** Otros procesos del equipo pueden usar la API local sin autenticarse. Mantén el servidor en `127.0.0.1` y evita exponerlo a Internet. Los informes de evaluación contienen preguntas y respuestas. Guárdalos en privado. Para detener el servidor, pulsa **Ctrl+C** en la primera terminal.

## Exportar imágenes

Ejecuta este comando desde la carpeta del proyecto, incluso con el servidor apagado.

```sh
npm run images -- --input web/public/examples/chip.webp --out .work/chip-kit
```

Abre `.work/chip-kit/picture.html` en el navegador. El archivo `manifest.json` indica las dimensiones y el tamaño en bytes de las cuatro variantes WebP y las cuatro JPEG. Elige una carpeta de destino nueva para cada exportación. [Cómo procesar una carpeta de imágenes](images.md).
