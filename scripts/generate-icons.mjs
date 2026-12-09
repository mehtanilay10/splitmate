// Generates PWA icons matching the SplitMateGlyph brand mark used in the navbar.
// Run: node scripts/generate-icons.mjs
import { mkdir } from 'node:fs/promises'
import sharp from 'sharp'

const BG = '#101113' // --background (dark)
const FG = '#edece8' // --foreground (dark)
const PRIMARY = '#31b987' // --primary (dark)
const RAISED = '#1e2024' // --surface-raised (dark)

function iconSvg(size) {
  // Tile proportions mirror the navbar BrandMark: 8x8 tile with a 4x4 glyph.
  const tile = size * 0.62
  const tileX = (size - tile) / 2
  const tileRx = tile * 0.18
  const glyph = tile * 0.52
  const glyphX = (size - glyph) / 2
  const glyphY = glyphX
  const s = glyph / 24 // scale from the 24x24 glyph viewBox

  const bars = [
    { x: 3, y: 4, w: 7, h: 16, rx: 1.5, fill: FG, opacity: 0.9 },
    { x: 13, y: 4, w: 8, h: 9, rx: 1.5, fill: FG, opacity: 0.35 },
    { x: 13, y: 16, w: 8, h: 4, rx: 1.25, fill: PRIMARY, opacity: 1 },
  ]
    .map(
      (b) =>
        `<rect x="${glyphX + b.x * s}" y="${glyphY + b.y * s}" width="${b.w * s}" height="${
          b.h * s
        }" rx="${b.rx * s}" fill="${b.fill}" fill-opacity="${b.opacity}"/>`
    )
    .join('')

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <rect width="${size}" height="${size}" fill="${BG}"/>
  <rect x="${tileX}" y="${tileX}" width="${tile}" height="${tile}" rx="${tileRx}" fill="${RAISED}" stroke="rgba(255,255,255,0.08)"/>
  ${bars}
</svg>`
}

const outDir = new URL('../public/icons/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
await mkdir(outDir, { recursive: true })

for (const size of [180, 192, 512]) {
  const file = `${outDir}/icon-${size}x${size}.png`
  await sharp(Buffer.from(iconSvg(size))).png({ compressionLevel: 9 }).toFile(file)
  console.log('wrote', file)
}
