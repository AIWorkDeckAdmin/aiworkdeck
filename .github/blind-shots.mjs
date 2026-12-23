import { chromium } from 'playwright'
import { execSync } from 'child_process'
import fs from 'fs'
const W = 'https://www.chengchuan.example', APP = 'https://app.chengchuan.example'
const b = await chromium.launch({ args: ['--use-mock-keychain', '--password-store=basic'] })
let n = 0
async function shot(p, name) {
  await p.waitForTimeout(2500)
  await p.screenshot({ path: `/tmp/shots/${name}.png` })
  const t = await p.evaluate(() => document.body.innerText).catch(() => '')
  fs.writeFileSync(`/tmp/shots/${name}.txt`, `${p.url()}\n${await p.title()}\n${t}`)
  console.log('SHOT', name, p.url(), await p.title())
}
async function go(p, url, name) {
  try { await p.goto(url, { waitUntil: 'networkidle', timeout: 60000 }) } catch (e) { console.log('goto', url, e.message.split('\n')[0]) }
  if (name) await shot(p, name)
}
const ctx = (o = {}) => b.newContext({ ignoreHTTPSErrors: true, locale: 'zh-CN', viewport: { width: 1440, height: 900 }, ...o })
// website, logged out: both languages, both themes, phone width
for (const scheme of ['light', 'dark']) {
  const c = await ctx({ colorScheme: scheme }); const p = await c.newPage()
  for (const lang of ['zh', 'en']) {
    await go(p, `${W}/${lang}`, `web-home-${lang}-${scheme}`)
    await go(p, `${W}/${lang}/account`, `web-signin-${lang}-${scheme}`)
  }
  await go(p, `${W}/zh/terms`, `web-terms-${scheme}`)
  await c.close()
}
{ const c = await ctx({ viewport: { width: 390, height: 844 }, isMobile: true }); const p = await c.newPage(); await go(p, `${W}/zh`, 'web-home-phonewidth'); await c.close() }
// first visit: set a password with a rehearsal SMS code, then look at the signed-in account page
const c = await ctx(); const p = await c.newPage()
await go(p, `${W}/zh/account`)
p.on('console', m => m.type() === 'error' && console.log('console error:', m.text().slice(0, 200)))
p.on('requestfailed', r => console.log('request failed:', r.url().slice(0, 200)))
p.on('request', r => { if (!/chengchuan\.example|^data:|^blob:/.test(r.url())) console.log('outside request:', r.url().slice(0, 200)) })
try {
  await p.getByText('设置密码').first().click(); await p.waitForTimeout(2000)
  await p.locator('input:visible').first().fill('13900001234'); await p.waitForTimeout(8000)
  const btn = p.getByRole('button', { name: /获取验证码/ })
  console.log('get-code button enabled:', await btn.isEnabled())
  await shot(p, 'web-set-password')
  if (!(await btn.isEnabled())) { await p.getByText('使用兼容验证').click(); await p.waitForTimeout(5000); await shot(p, 'web-compat-check') }
  console.log('get-code button enabled now:', await btn.isEnabled())
  await btn.click({ timeout: 10000 }); await p.waitForTimeout(4000); await shot(p, 'web-after-getcode')
  const out = execSync('/root/aiworkdeck/deploy/self-host/awd-host.sh sms-code').toString(); console.log('sms-code:', out)
  const code = out.match(/"code":"(\d+)"/)[1]
  await p.locator('input:visible').nth(1).fill(code)
  await p.getByRole('button', { name: '验证并继续' }).click(); await p.waitForTimeout(5000); await shot(p, 'web-password-step')
  for (const i of await p.locator('input[type=password]:visible').all()) await i.fill('Walk-test-2026!')
  await p.locator('form button[type=submit]:visible').last().click(); await p.waitForTimeout(6000)
} catch (e) { console.log('signup failed', e.message.split('\n')[0]) }
await shot(p, 'web-account-signed-in')
await go(p, `${W}/web/`, 'web-editor')
await p.waitForTimeout(30000); await shot(p, 'web-editor-later')
await go(p, 'https://case.chengchuan.example/', 'case-portal')
await go(p, 'https://addin.chengchuan.example/office-addin/taskpane.html', 'office-taskpane')
await go(p, 'https://addin.chengchuan.example/wps-addin/install.html', 'wps-install')
// full browser workbench, signed in as the admin the handbook command prints
const admin = execSync('/root/aiworkdeck/deploy/self-host/awd-host.sh admin').toString()
const pw = admin.match(/app 管理员 admin 初始口令：(\S+)/)[1]
const a = await ctx(); const q = await a.newPage()
await go(q, `${APP}/`)
const click = async (re) => {
  for (const l of [q.getByTitle(re), q.getByLabel(re), q.getByText(re)]) {
    for (const el of await l.all()) { if (await el.isVisible().catch(() => false)) { await el.click({ timeout: 3000 }).catch(() => {}); await q.waitForTimeout(3000); console.log('clicked', re); return true } }
  }
  console.log('not found', re); return false
}
const titles = async () => console.log('titles:', await q.evaluate(() => [...document.querySelectorAll('[title],[aria-label]')].map(e => e.title || e.getAttribute('aria-label')).join(' | ')))
try {
  await q.locator('input:visible').nth(0).fill('admin'); await q.locator('input:visible').nth(1).fill(pw)
  await q.getByText(/^登\s*录$/).last().click(); await q.waitForTimeout(8000)
} catch (e) { console.log('app login failed', e.message.split('\n')[0]) }
await shot(q, 'app-workbench'); await titles()
const menu = async (item) => { await q.getByTitle(/^(设置|Settings)$/).first().click().catch(e => console.log(e.message.split('\n')[0])); await q.waitForTimeout(1500); await q.getByText(item).last().click().catch(e => console.log(e.message.split('\n')[0])); await q.waitForTimeout(5000) }
await menu(/^设置$/); await shot(q, 'app-settings'); await titles()
console.log('settings text:', (await q.evaluate(() => document.body.innerText)).slice(0, 2500).replace(/\n/g, ' / '))
for (const [re, n] of [[/^关于/, 'about'], [/^(账户|账号)/, 'account'], [/^(AI|模型)/, 'ai'], [/^(许可|开源)/, 'licence']]) { if (await click(re)) { await shot(q, 'app-' + n); console.log(n, 'text:', (await q.evaluate(() => document.body.innerText)).slice(0, 2000).replace(/\n/g, ' / ')) } }
await q.getByTitle(/^外观$/).first().click().catch(() => {}); await q.getByText(/^深色$/).last().click().catch(() => {}); await q.waitForTimeout(2000); await shot(q, 'app-settings-dark')
for (const [u, n] of [['zh/about', 'web-about'], ['zh/pricing', 'web-pricing'], ['en/pricing', 'web-pricing-en'], ['zh/community', 'web-community'], ['zh/download', 'web-download'], ['zh/start', 'web-start']]) await go(p, `${W}/${u}`, n)
await b.close()
