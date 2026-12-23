import { animateJob } from './device.js'
import { generate, snippet, inspectRequest, parseRequest } from './client.js'
import { judge, expected, parseCases, sampleCases } from './checks.js'

const $ = (id) => document.getElementById(id)
const presets = {
  code: 'Write a concise TypeScript function using Set to remove duplicate strings while keeping their original order. Include one example. Return only code.',
  extract:
    'Extract city and quantity from “Ship 3 boxes to Oslo”. Reply only with a JSON object using the keys city and quantity.',
  brief:
    'Summarize these meeting notes in two bullets. The demo moved to Friday. Maya will send invitations today. Adit will test the checkout by Thursday.',
}
const descriptions = {
  playground: 'Run a language model on your GPU.',
  checks: 'Test the same model against a set of expected answers.',
  api: 'Test a local request and copy it into your app.',
}
let state,
  active,
  kind = 'curl',
  report
const base = location.origin + '/v1'
const smallTime = (ms) => (ms >= 1000 ? (ms / 1000).toFixed(2) + ' s' : Math.round(ms) + ' ms')
const text = (id, s) => {
  if ($(id).textContent !== s) $(id).textContent = s
}
function problem(value = '') {
  text('error', value)
  $('error').hidden = !value
}
function tab() {
  const key = location.hash.slice(1)
  const page = Object.hasOwn(descriptions, key) ? key : 'playground'
  if (Object.hasOwn(presets, key) && !active) choose(key)
  for (const id in descriptions) $(id).hidden = id !== page
  for (const a of document.querySelectorAll('nav a')) {
    if (a.hash === '#' + page) a.setAttribute('aria-current', 'page')
    else a.removeAttribute('aria-current')
  }
  text('subtitle', descriptions[page])
  $('settings').hidden = page !== 'playground'
  $('api-help').hidden = page !== 'api'
  window.scrollTo(0, 0)
  if (page === 'api') {
    syncRequest()
    showCode()
  }
}
function selection(id, selected) {
  for (const el of $(id).querySelectorAll('button'))
    el.setAttribute('aria-pressed', String(el.dataset.id === selected))
}
function payload(prompt = $('prompt').value, json = $('json').checked) {
  const system = $('system').value.trim()
  const messages = system ? [{ role: 'system', content: system }] : []
  messages.push({ role: 'user', content: prompt })
  return {
    model: state?.model ?? 'local-model',
    messages,
    temperature: Number($('temp').value),
    max_tokens: Number($('tokens').value),
    ...(json ? { response_format: { type: 'json_object' } } : {}),
  }
}
const hints = {
  curl: 'Run in a POSIX shell.',
  python: 'Save as chat.py and run python3 chat.py.',
  typescript: 'Save as chat.ts and run npx tsx chat.ts from the project directory.',
  javascript: 'Save as chat.mjs and run node chat.mjs.',
}
let route = 'chat'
let edited = false
let lastTemplate = ''
let canSend = false

function clearResponse() {
  text('http-status', '')
  text('api-wait', 'Send a request to inspect the local response.')
  $('api-wait').hidden = false
  $('http-response').hidden = true
  text('http-response', '')
  $('copy-response').disabled = true
}
function syncRequest() {
  if (!state || edited) return
  const body = JSON.stringify({ ...payload(), stream: false }, null, 2)
  if (lastTemplate === body) return
  lastTemplate = body
  $('request').value = body
  if (route === 'chat') clearResponse()
  showCode()
}
function showCode() {
  const get = route === 'models'
  const previous = $('api-note')
  $('method').textContent = get ? 'GET' : 'POST'
  text('resource', get ? '/models' : '/chat/completions')
  $('api-body').hidden = $('stream-label').hidden = get
  $('get-note').hidden = $('get-guide').hidden = !get
  $('chat-guide').hidden = get
  selection('routes', route)
  selection('languages', kind)
  text(
    'code-hint',
    hints[kind] +
      ' The snippet includes the visible request. Keep private prompts out of source control and shell history.',
  )
  let body = null
  try {
    if (!get) {
      const request = parseRequest($('request').value)
      body = request.value
      $('api-stream').checked = body.stream === true
      text('api-note', request.size.toLocaleString('en-US') + ' B')
    } else text('api-note', 'No request body')
    previous.removeAttribute('data-error')
    $('request').removeAttribute('aria-invalid')
    text('example', snippet(kind, base, body, { asWritten: true }))
    canSend = true
  } catch (error) {
    canSend = false
    if (state) {
      previous.toggleAttribute('data-error', true)
      $('request').setAttribute('aria-invalid', 'true')
    }
    text('api-note', state ? error.message : 'Connecting…')
    text('example', state ? 'Fix the request to generate code.' : 'Connecting to Model Lab…')
  }
  $('copy-code').disabled = !canSend
  apiControls()
}
function apiControls() {
  const running = active?.mode === 'send'
  const lock = !!active
  $('send').textContent = running ? 'Stop' : 'Send request'
  $('send').classList.toggle('running', running)
  $('send').disabled =
    !running &&
    (lock || !state || !canSend || (route === 'chat' && (state.busy || state.phase === 'stopping')))
  $('request').disabled = $('reset-body').disabled = lock || !state
  $('api-stream').disabled = lock || !state || !canSend
  for (const b of $('routes').querySelectorAll('button')) b.disabled = lock
}
function resetRequest() {
  if (active || !state) return
  edited = false
  lastTemplate = ''
  route = 'chat'
  syncRequest()
}
function editRequest() {
  edited = true
  clearResponse()
  showCode()
}
async function sendRequest(signal) {
  clearResponse()
  const body = route === 'chat' ? parseRequest($('request').value).value : null
  const output = $('http-response')
  const started = performance.now()
  const label = $('http-status')
  let code = ''
  let status = ''
  label.removeAttribute('data-error')
  text('http-status', 'Sending…')
  text('api-wait', route === 'models' ? 'Reading the model ID…' : 'Waiting for the local model…')
  try {
    const ok = await inspectRequest(
      body,
      signal,
      (http, stream) => {
        code = 'HTTP ' + http
        text('http-status', code + (stream ? ' · Streaming' : ''))
      },
      (part) => {
        $('api-wait').hidden = true
        output.hidden = false
        const follow = output.scrollHeight - output.clientHeight - output.scrollTop < 36
        output.append(part)
        if (follow) output.scrollTop = output.scrollHeight
      },
    )
    status = ok ? 'Complete' : 'Request failed'
    label.toggleAttribute('data-error', !ok)
  } catch {
    status = signal.aborted ? 'Stopped' : 'Interrupted'
    label.toggleAttribute('data-error', !signal.aborted)
    text(
      'api-wait',
      signal.aborted ? 'Request stopped.' : 'No response. Check that Model Lab is running.',
    )
  } finally {
    text(
      'http-status',
      [code, status, smallTime(performance.now() - started)].filter(Boolean).join(' · '),
    )
    $('copy-response').disabled = !output.textContent
  }
}
function choose(id) {
  $('prompt').value = presets[id]
  $('json').checked = id === 'extract'
  selection('presets', id)
  clearResult()
}
function clearResult() {
  text('answer', '')
  $('answer').hidden = true
  $('waiting').hidden = false
  text('waiting', 'Run a prompt to see the response here.')
  text('metrics', '')
  text('run-status', 'One request at a time')
  $('copy').disabled = true
}
function controls() {
  const listing = active?.mode === 'send' && route === 'models'
  animateJob((!!active && !listing) || !!state?.busy)
  const lock = !!active
  const busy = state?.busy || state?.phase === 'stopping' || !state
  const running = active?.mode
  for (const name of ['run', 'test']) {
    const b = $(name)
    b.disabled = running !== name && (lock || busy)
    b.classList.toggle('running', running === name)
    b.textContent = running === name ? 'Stop' : name === 'run' ? 'Run prompt' : 'Run checks'
  }
  for (const e of document.querySelectorAll(
    '#presets button, #prompt, #system, #json, #temp, #tokens, #samples, #openfile, #cases',
  ))
    e.disabled = lock
  $('load').disabled = lock || busy
  $('load').textContent =
    state?.phase === 'ready' ? 'Unload model' : state?.phase === 'starting' ? 'Loading…' : 'Load model'
  $('save').disabled = !report || lock
  apiControls()
}
function paint(value) {
  const initial = !state
  state = value
  if (initial) {
    tab()
  }
  const { model, phase, gpu, layers, total, loadMs, context, size, idleSeconds, problem: issue } = value
  text('name', model)
  text('size', (size / 1e9).toFixed(2) + ' GB · ' + context.toLocaleString('en-US') + ' context')
  $('phase').dataset.state = phase
  text(
    'phase',
    {
      ready: 'GPU loaded',
      starting: 'Loading model',
      stopping: 'Unloading',
      idle: 'On demand',
      failed: 'Load failed',
    }[phase] ?? 'Unavailable',
  )
  const ready = phase === 'ready'
  text('gpu', gpu ? gpu.name + ' · ' + gpu.backend : 'GPU offload')
  text('layers', ready ? layers + ' / ' + total + ' layers' : '')
  const count = Math.min(total || 29, 96)
  const bar = $('cells')
  const key = phase + layers + '/' + count
  if (bar.dataset.bar !== key) {
    bar.dataset.bar = key
    bar.replaceChildren(
      ...Array.from({ length: count }, (_, i) => {
        const cell = document.createElement('i')
        if (ready && (i * total) / count < layers) cell.className = 'on'
        return cell
      }),
    )
  }
  const delay = idleSeconds % 60 === 0 ? idleSeconds / 60 + ' min' : idleSeconds + ' s'
  text(
    'info',
    issue ??
      (ready
        ? 'Loaded in ' + smallTime(loadMs) + '. Unloads after ' + delay + ' idle.'
        : phase === 'starting'
          ? 'Loading weights and checking GPU layers.'
          : phase === 'stopping'
            ? 'Releasing model memory.'
            : 'Your next prompt loads the model on this device.'),
  )
  controls()
  if (!$('api').hidden) syncRequest()
}
let latest = 0
async function refresh() {
  const tick = ++latest
  try {
    const response = await fetch('/runtime', { signal: AbortSignal.timeout(4000) })
    if (!response.ok) throw Error()
    const value = await response.json()
    if (tick === latest) paint(value)
  } catch {
    if (tick !== latest) return
    state = null
    controls()
    text('phase', 'Disconnected')
    text('info', 'Start Model Lab again to reconnect.')
    text('layers', '')
    $('cells').replaceChildren()
    $('cells').removeAttribute('data-bar')
  }
}
function resetChecks() {
  report = null
  text('results', 'No checks run yet.')
  text('summary', 'Results')
  $('save').disabled = true
  const count = $('cases')
    .value.split('\n')
    .filter((line) => line.trim()).length
  text('count', count + ' / 12 cases')
}
function metrics(result) {
  const values = []
  if (result.tokensPerSecond != null) values.push(result.tokensPerSecond.toFixed(1) + ' tokens/s')
  if (result.firstTokenMs != null) values.push(smallTime(result.firstTokenMs) + ' to first token')
  if (result.completionTokens != null) values.push(result.completionTokens + ' output tokens')
  values.push(smallTime(result.elapsedMs) + ' total')
  $('metrics').replaceChildren(
    ...values.map((v) => {
      const node = document.createElement('span')
      node.textContent = v
      return node
    }),
  )
}
async function run(signal) {
  const input = $('prompt').value.trim()
  if (!input) throw Error('Enter a prompt first.')
  clearResult()
  text('run-status', 'Generating…')
  text(
    'waiting',
    state?.phase === 'ready' ? 'Waiting for the first token…' : 'Loading the model on your GPU…',
  )
  const result = await generate(payload(input), signal, (part) => {
    $('waiting').hidden = true
    $('answer').hidden = false
    const output = $('answer')
    const follow = output.scrollHeight - output.clientHeight - output.scrollTop < 36
    output.append(part)
    if (follow) output.scrollTop = output.scrollHeight
  })
  if (!result.text) throw Error('The model returned no text. Try raising the output limit.')
  metrics(result)
  text('run-status', result.finishReason === 'length' ? 'Output limit reached' : 'Complete')
  $('copy').disabled = false
  if ($('json').checked) {
    try {
      JSON.parse(result.text)
    } catch {
      throw Error('Incomplete JSON. Increase the output limit and retry.')
    }
  }
}
function renderRow(row) {
  const details = document.createElement('details')
  details.className = 'case ' + (row.pass ? 'pass' : 'fail')
  const title = document.createElement('summary')
  title.textContent = (row.pass ? 'Pass' : 'Fail') + ' · ' + row.test.prompt
  const view = document.createElement('pre')
  view.textContent =
    expected(row.test) + '\n\n' + row.result.text + '\n\n' + smallTime(row.result.elapsedMs)
  details.append(title, view)
  $('results').append(details)
}
async function check(signal) {
  const items = parseCases($('cases').value)
  const start = payload()
  report = {
    model: start.model,
    system: $('system').value,
    temperature: 0,
    max_tokens: start.max_tokens,
    created: new Date().toISOString(),
    total: items.length,
    results: [],
  }
  text('results', '')
  let passed = 0
  for (const [i, test] of items.entries()) {
    signal.throwIfAborted()
    text('summary', 'Running ' + (i + 1) + ' of ' + items.length)
    const result = await generate({ ...payload(test.prompt, !!test.json), temperature: 0 }, signal)
    const pass = result.finishReason !== 'length' && judge(test, result.text)
    if (pass) passed++
    const row = { test, result, pass }
    report.results.push(row)
    renderRow(row)
  }
  text('summary', passed + ' of ' + items.length + ' passed')
}
async function perform(mode, task) {
  if (active) {
    if (active.mode === mode) active.controller.abort()
    return
  }
  if (!state || (state.busy && !(mode === 'send' && route === 'models'))) return
  const controller = new AbortController()
  active = { mode, controller }
  problem()
  controls()
  try {
    await task(controller.signal)
  } catch (e) {
    const cancelled = controller.signal.aborted
    if (!cancelled) problem(e.message)
    if (mode === 'run') {
      text('run-status', cancelled ? 'Stopped' : 'Stopped with an error')
      text('waiting', cancelled ? 'Generation stopped.' : 'No response yet.')
      $('copy').disabled = !$('answer').textContent
    }
    if (mode === 'test') text('summary', cancelled ? 'Checks stopped' : 'Checks interrupted')
  } finally {
    active = null
    controls()
    await refresh()
  }
}
function copy(button, value) {
  $(button).addEventListener('click', async () => {
    const label = $(button).textContent
    try {
      await navigator.clipboard.writeText(value())
      text(button, 'Copied')
      $(button).disabled = true
      setTimeout(() => {
        text(button, label)
        $(button).disabled =
          (button === 'copy' && !$('answer').textContent) ||
          (button === 'copy-response' && !$('http-response').textContent) ||
          (button === 'copy-code' && !canSend)
      }, 1300)
    } catch {
      problem('Copy unavailable. Select the text and copy it manually.')
    }
  })
}
$('load').onclick = () =>
  perform('load', async (signal) => {
    const action = state.phase === 'ready' ? 'unload' : 'load'
    const reply = await fetch('/runtime/' + action, {
      method: 'POST',
      signal,
      headers: { 'X-GIPYU-Action': 'runtime' },
    })
    if (!reply.ok) throw Error('Could not ' + action + ' the model. Check the GPU panel.')
  })
$('run').onclick = () => perform('run', run)
$('test').onclick = () => perform('test', check)
$('send').onclick = () => perform('send', sendRequest)
$('request').oninput = editRequest
$('request').onkeydown = (e) => {
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !active) {
    e.preventDefault()
    $('send').click()
  }
}
$('api-stream').onchange = () => {
  const { value } = parseRequest($('request').value)
  value.stream = $('api-stream').checked
  if (value.stream) value.stream_options ??= { include_usage: true }
  else delete value.stream_options
  $('request').value = JSON.stringify(value, null, 2)
  editRequest()
}
$('reset-body').onclick = resetRequest
$('handoff').onclick = resetRequest
for (const b of $('routes').querySelectorAll('button'))
  b.onclick = () => {
    if (route === b.dataset.id) return
    route = b.dataset.id
    clearResponse()
    showCode()
  }
copy('copy-response', () => $('http-response').textContent)

$('prompt').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !active) {
    e.preventDefault()
    $('run').click()
  }
})
$('prompt').oninput = () => {
  selection('presets', '')
  clearResult()
}
for (const b of $('presets').querySelectorAll('button')) b.onclick = () => choose(b.dataset.id)
for (const b of $('languages').querySelectorAll('button'))
  b.onclick = () => {
    kind = b.dataset.id
    showCode()
  }
for (const id of ['temp', 'tokens'])
  $(id).oninput = () => {
    text(id + '-label', $(id).value)
  }
$('samples').onclick = () => {
  $('cases').value = sampleCases
  resetChecks()
  problem()
}
$('cases').oninput = resetChecks
$('openfile').onclick = () => $('input-file').click()
$('input-file').onchange = async (e) => {
  const file = e.target.files[0]
  if (!file) return
  e.target.value = ''
  try {
    if (file.size > 256000) throw Error('Choose a JSONL file up to 256 KB.')
    const content = await file.text()
    parseCases(content)
    if (active) return
    $('cases').value = content
    resetChecks()
    problem()
  } catch (e) {
    problem(e.message)
  }
}
$('save').onclick = () => {
  if (!report) return
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }))
  a.download = 'gipyu-checks.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
$('custom').onclick = () => $('own').showModal()
const extraPort = location.port === '4673' ? 4675 : 4673
text('own-command', 'npm run models -- --model "/path/to/model.gguf" --port ' + extraPort)
text(
  'other',
  'Open http://127.0.0.1:' +
    extraPort +
    '/ in this browser. Unload the first model to free memory before loading a larger one.',
)
text(
  'compare-command',
  'npm run model:check -- --input gipyu-checks.json --port ' + location.port + ' --out next-run.json',
)
copy('copy-checks', () => $('compare-command').textContent)
text('url', base)
copy('copy', () => $('answer').textContent)
copy('copy-url', () => base)
copy('copy-code', () => $('example').textContent)
copy('copy-own', () => $('own-command').textContent)
$('cases').value = sampleCases
resetChecks()
choose('code')
controls()
tab()
window.addEventListener('hashchange', tab)
window.addEventListener('pagehide', () => active?.controller.abort())
void refresh()
setInterval(() => {
  if (!document.hidden) void refresh()
}, 2000)
