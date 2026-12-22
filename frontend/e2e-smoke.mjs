import { chromium } from 'playwright-core'
import fs from 'node:fs'

const BASE = 'http://127.0.0.1:5173'
const OUT = '/tmp/nikestock-shots'
fs.mkdirSync(OUT, { recursive: true })

const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
  args: ['--no-sandbox'],
})
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
const page = await context.newPage()
const errors = []
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(`[console] ${msg.text()}`)
})
page.on('pageerror', (err) => errors.push(`[pageerror] ${err.message}`))

async function shot(name) {
  await page.waitForTimeout(700)
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: false })
  console.log('shot', name)
}

async function login(email, password) {
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' })
  await page.fill('input[type=email]', email)
  await page.fill('input[type=password]', password)
  await page.click('button[type=submit]')
  await page.waitForURL('**/dashboard', { timeout: 15000 })
  await page.waitForLoadState('networkidle')
}

// 1. Login page
await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' })
await shot('01-login')

// 2. Admin login via demo card
await page.click('button:has-text("admin@nikestock.id")')
await page.click('button[type=submit]')
await page.waitForURL('**/dashboard', { timeout: 20000 })
await page.waitForLoadState('networkidle')
await shot('02-dashboard-admin')

const adminPages = [
  ['products', '03-products'],
  ['inventory', '04-inventory'],
  ['sales', '05-sales'],
  ['forecast', '06-forecast'],
  ['recommendations', '07-recommendations-admin'],
  ['reports', '08-reports'],
  ['users', '09-users'],
]
for (const [path, name] of adminPages) {
  await page.goto(`${BASE}/${path}`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(600)
  await shot(name)
}

// 3. Forecast detail modal (chart)
await page.goto(`${BASE}/forecast`, { waitUntil: 'networkidle' })
await page.waitForTimeout(800)
await page.locator('button:has-text("Lihat grafik")').first().click()
await page.waitForSelector('text=Rincian Prediksi Harian', { timeout: 15000 })
await page.waitForTimeout(1200)
await shot('10-forecast-detail')
await page.keyboard.press('Escape')
await page.waitForTimeout(300)

// 4. Reports tabs
await page.goto(`${BASE}/reports`, { waitUntil: 'networkidle' })
for (const [label, name] of [
  ['Mutasi Stok', '11-report-movements'],
  ['Prediksi & Restock', '12-report-forecast'],
  ['Performa Model', '13-report-performance'],
]) {
  await page.click(`button:has-text("${label}")`)
  await page.waitForTimeout(900)
  await shot(name)
}

// 5. Logout -> Manager login
await page.click('button:has-text("Keluar")')
await page.waitForURL('**/login', { timeout: 10000 })
await page.click('button:has-text("manager@nikestock.id")')
await page.click('button[type=submit]')
await page.waitForURL('**/dashboard', { timeout: 15000 })
await page.waitForLoadState('networkidle')
await shot('14-dashboard-manager')

await page.goto(`${BASE}/recommendations`, { waitUntil: 'networkidle' })
await page.waitForTimeout(900)
await shot('15-recommendations-manager')

// Manager approves the first pending recommendation
const approveBtn = page.locator('button:has-text("Setujui"):not([disabled])').first()
if (await approveBtn.count()) {
  await approveBtn.click()
  await page.waitForTimeout(500)
  await shot('16-approve-modal')
  await page.locator('.fixed button:has-text("Setujui")').last().click()
  await page.waitForTimeout(1500)
  await shot('17-after-approve')
} else {
  console.log('No pending recommendation to approve')
}

// Manager tries to visit /users -> redirected
await page.goto(`${BASE}/users`, { waitUntil: 'networkidle' })
console.log('manager visiting /users lands on:', page.url())

// 6. Logout -> Admin login -> receive approved item
await page.click('button:has-text("Keluar")')
await page.waitForURL('**/login', { timeout: 10000 })
await page.click('button:has-text("admin@nikestock.id")')
await page.click('button[type=submit]')
await page.waitForURL('**/dashboard', { timeout: 20000 })
await page.goto(`${BASE}/recommendations`, { waitUntil: 'networkidle' })
await page.waitForTimeout(900)
const receiveBtn = page.locator('button:has-text("Terima Barang"):not([disabled])').first()
if (await receiveBtn.count()) {
  await receiveBtn.click()
  await page.waitForTimeout(500)
  await page.locator('.fixed button:has-text("Terima Barang")').last().click()
  await page.waitForTimeout(1600)
  await shot('18-after-receive')
} else {
  console.log('No approved recommendation to receive')
}
await page.goto(`${BASE}/inventory`, { waitUntil: 'networkidle' })
await page.waitForTimeout(900)
await shot('19-inventory-after-receive')

console.log('ERRORS:', errors.length ? errors : 'none')
await browser.close()
