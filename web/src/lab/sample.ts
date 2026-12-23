// A tiny local WebGPU dispatch. The score is work completed per millisecond,
// not a measurement of video memory, bus bandwidth or model token throughput.
const code = `
@group(0) @binding(0) var<storage,read_write> vectors:array<vec4f>;
@compute @workgroup_size(64)
fn probe(@builtin(global_invocation_id) pos:vec3u) {
  var v = vectors[pos.x] + vec4f(0.125, 0.375, 0.625, 0.875);
  for (var i=0u;i<32u;i++) {
    v=fma(v.yzwx, vec4f(0.975, 0.875, 0.75, 0.625), v * 0.015);
  }
  vectors[pos.x]=v;
}`

export async function sampleGPU(adapter: GPUAdapter): Promise<number | null> {
  let device: GPUDevice | undefined
  let expired = false
  let clock = 0
  async function sample() {
    const gpu = await adapter.requestDevice()
    device = gpu
    if (expired) {
      gpu.destroy()
      return null
    }
    let failed = false
    gpu.addEventListener('uncapturederror', () => {
      failed = true
    })
    const pipeline = await gpu.createComputePipelineAsync({
      layout: 'auto',
      compute: { module: gpu.createShaderModule({ code }), entryPoint: 'probe' },
    })
    if (expired) return null
    const buffer = gpu.createBuffer({ size: 8 * 1024 * 1024, usage: GPUBufferUsage.STORAGE })
    const bind = gpu.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: { buffer } }],
    })
    async function batch(n: number) {
      const encoder = gpu.createCommandEncoder()
      const pass = encoder.beginComputePass()
      pass.setPipeline(pipeline)
      pass.setBindGroup(0, bind)
      for (let i = 0; i < n; i++) pass.dispatchWorkgroups(8192)
      pass.end()
      const command = encoder.finish()
      const start = performance.now()
      gpu.queue.submit([command])
      await gpu.queue.onSubmittedWorkDone()
      return performance.now() - start
    }
    const warm = await batch(1)
    if (warm > 150 || failed || expired) return null
    const samples: number[] = []
    for (let i = 0; i < 3; i++) {
      const elapsed = await batch(8)
      if (failed || expired || elapsed <= 0) return null
      if (elapsed > 60) return elapsed
      samples.push(elapsed)
    }
    return samples.sort((a, b) => a - b)[1]
  }
  try {
    return await Promise.race([
      sample(),
      new Promise<null>((resolve) => {
        clock = window.setTimeout(() => resolve(null), 2500)
      }),
    ])
  } catch {
    return null
  } finally {
    expired = true
    window.clearTimeout(clock)
    device?.destroy()
  }
}
