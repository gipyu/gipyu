import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { link, mkdir, stat, unlink } from 'node:fs/promises'
import { dirname } from 'node:path'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { samplePath } from './runtime.mjs'

const digest = 'cc324af070c2ecbfd324a30884d2f951a7ff756aba85cb811a6ec436933bb046'
const url =
  'https://huggingface.co/Qwen/Qwen2.5-Coder-1.5B-Instruct-GGUF/resolve/main/qwen2.5-coder-1.5b-instruct-q4_k_m.gguf'
async function verify(file) {
  const hash = createHash('sha256')
  for await (const bytes of createReadStream(file)) hash.update(bytes)
  if (hash.digest('hex') !== digest) throw Error('Model checksum did not match the published SHA-256.')
}
async function main() {
  if (await stat(samplePath).catch(() => null)) {
    await verify(samplePath)
    return console.log('Verified the existing Qwen2.5-Coder 1.5B sample.')
  }
  console.log('Downloading Qwen2.5-Coder 1.5B Instruct Q4_K_M (1.12 GB).')
  await mkdir(dirname(samplePath), { recursive: true })
  const part = samplePath + '.' + process.pid + '.part'
  try {
    const task = spawn(
      'curl',
      [
        '-q',
        '-fsSL',
        '--proto',
        '=https',
        '--proto-redir',
        '=https',
        '--connect-timeout',
        '15',
        '--max-time',
        '1200',
        '-o',
        part,
        url,
      ],
      { stdio: 'ignore' },
    )
    if ((await once(task, 'exit'))[0] !== 0) throw Error('Download failed. Check curl and your network.')
    await verify(part)
    await link(part, samplePath)
    console.log('Verified sample. Start with npm run models.')
  } finally {
    await unlink(part).catch(() => {})
  }
}
main().catch((e) => {
  console.error(e.message)
  process.exitCode = 1
})
