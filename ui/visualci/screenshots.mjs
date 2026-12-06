// Screenshots of the song list (page 3 of 5, so the paginator shows a current page)
// and the album grid in every theme, for VisualCI. Expects a Navidrome server with an
// empty database at ND_URL, scanning the library written by visualci/library.mjs.
// usage: node visualci/screenshots.mjs <out folder>
import { mkdirSync, readFileSync } from 'node:fs'
import { chromium } from 'playwright'

const out = process.argv[2] || 'visualci-out'
// The theme ids, in the order of src/themes/index.js's default export
const themeIndex = readFileSync(
  new URL('../src/themes/index.js', import.meta.url),
  'utf8',
)
const themes = [
  ...themeIndex.split('export default')[1].matchAll(/^\s+(\w+Theme),/gm),
].map((m) => m[1])
if (themes.length < 2) throw new Error('no themes found in src/themes/index.js')
const base = process.env.ND_URL || 'http://127.0.0.1:4533'
const NOW = new Date('2026-06-10T09:00:00Z')
mkdirSync(out, { recursive: true })

const CSS = `
*, *::before, *::after { transition: none !important; animation: none !important; caret-color: transparent !important; }
`

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  // Render the same pixels on every run
  args: [
    '--disable-partial-raster',
    '--run-all-compositor-stages-before-draw',
    '--disable-checker-imaging',
    '--disable-threaded-animation',
    '--disable-threaded-scrolling',
    '--force-color-profile=srgb',
    '--font-render-hinting=none',
    '--disable-lcd-text',
  ],
})
const context = await browser.newContext({
  viewport: { width: 1280, height: 900 },
  reducedMotion: 'reduce',
  timezoneId: 'UTC',
  locale: 'en-US',
})
const page = await context.newPage()
await page.clock.setFixedTime(NOW)

// The first visit asks for an admin user; creating it signs us in.
await page.goto(`${base}/app/#/login`)
await page.locator('input[name="username"]').fill('admin')
await page.locator('input[name="password"]').fill('visualci-password')
const confirm = page.locator('input[name="confirmPassword"]')
if (await confirm.count()) await confirm.fill('visualci-password')
await page.locator('button[type="submit"]').click()
await page.waitForURL((url) => !url.hash.startsWith('#/login'))

// Wait for the scan to find every song.
for (let i = 0; ; i++) {
  const total = await page.evaluate(async (base) => {
    const r = await fetch(`${base}/api/song?_start=0&_end=1`, {
      headers: {
        'x-nd-authorization': `Bearer ${localStorage.getItem('token')}`,
      },
    })
    return Number(r.headers.get('x-total-count') || 0)
  }, base)
  if (total >= 43) break
  if (i > 120) throw new Error(`scan incomplete: ${total} songs`)
  await page.waitForTimeout(1000)
}

const screens = [
  ['songs', '/app/#/song?page=3&perPage=10&sort=title&order=ASC'],
  ['albums', '/app/#/album/all?sort=name&order=ASC'],
]

for (const theme of themes) {
  for (const [name, path] of screens) {
    // Set the theme from a page of the same origin where the app isn't running,
    // or the app writes its current theme back over it.
    await page.goto(`${base}/ping`)
    await page.evaluate((theme) => {
      const state = JSON.parse(localStorage.getItem('state') || '{}')
      localStorage.setItem('state', JSON.stringify({ ...state, theme }))
    }, theme)
    await page.goto(`${base}${path}`)
    await page.addStyleTag({ content: CSS })
    await page.waitForLoadState('networkidle')
    await page.evaluate(() => document.fonts.ready)
    await page.evaluate(async () => {
      await Promise.all(
        [...document.images].map((img) =>
          img.complete
            ? null
            : new Promise((r) => (img.onload = img.onerror = r)),
        ),
      )
    })
    await page.mouse.move(0, 0)
    await page.waitForTimeout(500)
    const file = `${name}-${theme.replace(/Theme$/, '').replace(/[A-Z]/g, (c, i) => (i ? '-' : '') + c.toLowerCase())}.png`
    await page.screenshot({ path: `${out}/${file}` })
  }
}

await browser.close()
console.log(`saved ${themes.length * screens.length} screenshots to ${out}`)
