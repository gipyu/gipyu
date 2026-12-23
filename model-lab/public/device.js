// The card follows job activity, not measured GPU utilization.
let handle,
  cancel,
  extended = false,
  layer = -1,
  jobs = 0,
  busy = false
const motion = matchMedia('(prefers-reduced-motion: reduce)')
const frame = document.getElementById('card-view')
const slot = frame.parentElement
const toggle = document.getElementById('cutaway')
const enlarge = document.getElementById('enlarge-gpu')
const inspector = document.getElementById('gpu-inspector')
const stage = document.getElementById('gpu-stage')
const controls = document.getElementById('gpu-controls')
const parts = [...controls.querySelectorAll('[data-part]')]
const caption = document.getElementById('gpu-caption')
const reset = document.getElementById('reset-view')
let yaw = 0,
  pitch = 0,
  pointer
const prefs = () => ({
  pro: { yaw, pitch },
  task: !motion.matches && (busy || jobs > 0),
  paused: motion.matches,
  reduced: motion.matches,
  layer,
  open: extended,
  labView: inspector.open ? 'expanded' : 'inline',
})
export function animateJob(active) {
  const wasWorking = frame.classList.contains('active')
  busy = active
  if (wasWorking === (busy || jobs > 0)) return
  frame.classList.toggle('active', busy || jobs > 0)
  handle?.state(prefs())
}
document.addEventListener('lab-job', (e) => {
  jobs = Math.max(0, jobs + e.detail)
  animateJob(busy)
})
function update() {
  toggle.textContent = layer >= 0 ? 'All layers' : extended ? 'Assemble' : 'See layers'
  toggle.setAttribute('aria-pressed', String(extended))
  parts.forEach((button, index) => button.setAttribute('aria-pressed', String(index === layer)))
  caption.textContent =
    parts[layer]?.dataset.part ??
    (extended
      ? 'Select a component to see it on its own.'
      : 'Explore the four layers of the GIPYU graphics card.')
  handle?.state(prefs())
}
// Rotation belongs to the enlarged view. No render loop runs at rest.
function aim(x, y) {
  yaw = Math.max(-Math.PI, Math.min(Math.PI, x))
  pitch = Math.max(-0.87, Math.min(1.35, y))
  reset.disabled = !yaw && !pitch
  handle?.state(prefs())
}
reset.onclick = () => aim(0, 0)
stage.addEventListener('pointerdown', (e) => {
  if (!e.isPrimary || e.button !== 0) return
  stage.setPointerCapture(e.pointerId)
  pointer = { id: e.pointerId, x: e.clientX, y: e.clientY, yaw, pitch }
  stage.classList.add('rotating')
})
stage.addEventListener('pointermove', (e) => {
  if (e.pointerId !== pointer?.id) return
  aim(
    pointer.yaw + ((e.clientX - pointer.x) * 4) / stage.clientWidth,
    pointer.pitch + ((e.clientY - pointer.y) * 2.5) / stage.clientHeight,
  )
})
stage.addEventListener('lostpointercapture', () => {
  pointer = undefined
  stage.classList.remove('rotating')
})
stage.addEventListener('keydown', (e) => {
  if (e.altKey || e.metaKey || e.ctrlKey) return
  switch (e.key) {
    case 'ArrowLeft':
      aim(yaw - 0.18, pitch)
      break
    case 'ArrowRight':
      aim(yaw + 0.18, pitch)
      break
    case 'ArrowUp':
      aim(yaw, pitch - 0.18)
      break
    case 'ArrowDown':
      aim(yaw, pitch + 0.18)
      break
    case 'Home':
      aim(0, 0)
      break
    default:
      return
  }
  e.preventDefault()
})
toggle.onclick = () => {
  if (layer < 0) extended = !extended
  layer = -1
  aim(0, 0)
  update()
}
parts.forEach((button, index) => {
  button.onclick = () => {
    extended = true
    layer = layer === index ? -1 : index
    aim(0, 0)
    update()
  }
})
// Keep one camera, WebGL context and model, including during an active job.
enlarge.onclick = () => {
  inspector.showModal()
  stage.append(frame)
  controls.prepend(toggle)
  update()
}
document.getElementById('close-gpu').onclick = () => inspector.close()
inspector.addEventListener('close', () => {
  if (inspector.open) return
  layer = -1
  aim(0, 0)
  frame.append(toggle)
  slot.prepend(frame)
  update()
  if (!enlarge.hidden) enlarge.focus({ preventScroll: true })
})
function dispose() {
  cancel?.abort()
  cancel = undefined
  handle?.dispose()
  handle = undefined
  frame.classList.remove('live')
  toggle.hidden = enlarge.hidden = true
  if (inspector.open) inspector.close()
  // A WebGL context that was explicitly released cannot be reused on this canvas.
  const canvas = frame.querySelector('canvas')
  canvas.replaceWith(canvas.cloneNode(false))
}
async function boot() {
  if (motion.matches || cancel) return
  const controller = (cancel = new AbortController())
  try {
    const view = await import('/graphic.js')
    controller.signal.throwIfAborted()
    const result = await view.mount(frame.querySelector('canvas'), prefs(), controller.signal, dispose)
    if (controller.signal.aborted) {
      result.dispose()
      return
    }
    handle = result
    frame.classList.add('live')
    toggle.hidden = enlarge.hidden = false
    update()
  } catch {
    if (cancel === controller) dispose()
  }
}
const near = new IntersectionObserver(([entry]) => {
  if (entry.isIntersecting) {
    near.disconnect()
    void boot()
  }
})
function observe() {
  near.disconnect()
  if (motion.matches) dispose()
  else near.observe(slot)
}
motion.addEventListener('change', observe)
observe()
window.addEventListener('pagehide', (e) => {
  if (!e.persisted) dispose()
})
