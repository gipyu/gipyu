import { parseArgs } from 'node:util'
import { readFile, writeFile, stat } from 'node:fs/promises'
import { parseCases, sampleCases, judge } from './public/checks.js'
import { generate } from './public/client.js'

async function load(path) {
  if (!path) return { cases: parseCases(sampleCases) }
  const info = await stat(path)
  if (!info.isFile() || info.size > 2 * 1024 ** 2)
    throw Error('Choose a JSONL file or a saved report up to 2 MiB.')
  const source = await readFile(path, 'utf8')
  // Never read a model path, address or custom code from a report.
  let doc
  try {
    doc = JSON.parse(source)
  } catch {
    /* Multi-line JSONL is parsed by parseCases. */
  }
  if (!Array.isArray(doc?.results)) return { cases: parseCases(source) }
  if (
    doc.total !== doc.results.length ||
    !doc.results.every((r) => typeof r?.pass === 'boolean' && r?.test) ||
    typeof doc.system !== 'string' ||
    doc.system.length > 4000 ||
    !Number.isInteger(doc.max_tokens) ||
    doc.max_tokens < 1 ||
    doc.max_tokens > 1024
  )
    throw Error('Choose a complete GIPYU checks report.')
  return {
    cases: parseCases(doc.results.map((r) => JSON.stringify(r.test)).join('\n')),
    previous: doc.results.map((r) => r.pass),
    system: doc.system,
    max: doc.max_tokens,
  }
}
async function main() {
  const { values } = parseArgs({
    options: {
      input: { type: 'string' },
      out: { type: 'string' },
      port: { type: 'string' },
      help: { type: 'boolean' },
    },
  })
  if (values.help)
    return console.log(
      'npm run model:check -- [--input cases.jsonl | --input gipyu-checks.json] [--out new.json] [--port 4672]',
    )
  const port = Number(values.port ?? 4672)
  if (!Number.isInteger(port) || port < 1024 || port > 65535)
    throw Error('Choose a port from 1024 to 65535.')
  const { cases, previous, system = '', max = 512 } = await load(values.input)
  const base = 'http://127.0.0.1:' + port
  const local = await fetch(base + '/runtime', { signal: AbortSignal.timeout(3000), redirect: 'error' })
    .then((r) => r.json())
    .catch(() => null)
  if (local?.service !== 'gipyu-model-lab') throw Error('Start Model Lab on the selected port first.')
  const report = {
    created: new Date().toISOString(),
    model: local.model,
    system,
    temperature: 0,
    max_tokens: max,
    total: cases.length,
    results: [],
  }
  let passed = 0,
    regressions = 0,
    improved = 0
  for (const [i, test] of cases.entries()) {
    const messages = system.trim() ? [{ role: 'system', content: system.trim() }] : []
    messages.push({ role: 'user', content: test.prompt })
    const request = {
      model: local.model,
      max_tokens: max,
      temperature: 0,
      messages,
      ...(test.json ? { response_format: { type: 'json_object' } } : {}),
    }
    const result = await generate(
      request,
      AbortSignal.timeout(185000),
      undefined,
      base + '/v1/chat/completions',
    )
    const pass = result.finishReason !== 'length' && judge(test, result.text)
    if (pass) passed++
    if (previous?.[i] === true && !pass) regressions++
    if (previous?.[i] === false && pass) improved++
    report.results.push({ test, result, pass, ...(previous ? { previous: previous[i] } : {}) })
  }
  if (values.out)
    await writeFile(values.out, JSON.stringify(report, null, 2) + '\n', { flag: 'wx', mode: 0o600 })
  console.log(
    JSON.stringify({
      model: local.model,
      total: cases.length,
      passed,
      failed: cases.length - passed,
      ...(previous ? { regressions, improved } : {}),
    }),
  )
  if (passed !== cases.length) process.exitCode = 1
}
main().catch((e) => {
  console.error(
    e.code === 'EEXIST'
      ? 'Output exists. Choose a new file.'
      : e.code
        ? 'Check file paths and local runtime availability.'
        : e.message,
  )
  process.exitCode = 2
})
