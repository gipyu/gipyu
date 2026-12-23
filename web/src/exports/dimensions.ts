import { checkDims, limits } from '../core.ts'

// Only local export tools accept a completed 8K image as input. Studio edits
// and pairing still use the standard photo limit.
export function exportDimensions(width: number, height: number) {
  return checkDims(width, height, limits.upscalePixels)
}
