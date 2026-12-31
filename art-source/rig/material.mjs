import sharp from 'sharp'
import fs from 'node:fs'
const tex = sharp('young_lightskinned_female_diffuse.png')
const { width, height } = await tex.metadata()
const path = JSON.parse(fs.readFileSync('uv.json'))
  .map(
    (face) =>
      'M' +
      face.map(([x, y]) => [Math.round(x * width), Math.round((1 - y) * height)].join(' ')).join('L') +
      'Z',
  )
  .join('')
const mask = Buffer.from(
  `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg"><path fill="white" stroke="white" stroke-width="10" d="${path}"/></svg>`,
)
const img = await tex
  .ensureAlpha()
  .composite([{ input: mask, blend: 'dest-in' }])
  .png()
  .toBuffer()
await sharp(img).resize(2048).webp({ quality: 94 }).toFile('../../public/skin.webp')
for (const [file, size] of [
  ['brown_eye', 512],
  ['eyebrow005', 512],
  ['eyelashes02', 512],
])
  await sharp(file + '.png')
    .resize(size)
    .webp({ quality: 92 })
    .toFile('../../public/' + file + '.webp')
