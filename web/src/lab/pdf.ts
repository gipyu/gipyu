import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist'
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
GlobalWorkerOptions.workerSrc = worker

export async function pdfText(data: ArrayBuffer) {
  const task = getDocument({
    data,
    disableFontFace: true,
    useSystemFonts: false,
    useWasm: false,
    maxImageSize: 0,
  })
  const timeout = window.setTimeout(() => {
    void task.destroy().catch(() => {})
  }, 20000)
  try {
    const pdf = await task.promise
    if (pdf.numPages > 50) throw Error('Too many pages')
    let result = ''
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i)
      const { items } = await page.getTextContent()
      result += items.map((x) => ('str' in x ? x.str + (x.hasEOL ? '\n' : ' ') : '')).join('') + '\n'
      page.cleanup()
      if (result.length > 250000 && i < pdf.numPages)
        throw new RangeError('Choose a shorter document, up to 250,000 characters.')
    }
    return result
  } finally {
    window.clearTimeout(timeout)
    await task.destroy()
  }
}
