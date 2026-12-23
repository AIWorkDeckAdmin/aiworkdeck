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
// sign in with a rehearsal SMS code
const c = await ctx(); const p = await c.newPage()
await go(p, `${W}/zh/account`)
try {
  await p.locator('input[type=tel], input[inputmode=numeric], input').first().fill('13900001234')
  await p.getByText(/获取验证码|发送验证码/).first().click()
  await p.waitForTimeout(3000)
  const out = execSync('/root/aiworkdeck/deploy/self-host/awd-host.sh sms-code').toString(); console.log('sms-code:', out)
  const code = out.match(/(?<!\d)\d{6}(?!\d)/g)?.pop() || out.match(/(?<!\d)\d{4}(?!\d)/g)?.pop()
  const inputs = p.locator('input:visible'); await inputs.nth(1).fill(code)
  for (const box of await p.locator('input[type=checkbox]:visible').all()) await box.check().catch(() => {})
  await p.getByRole('button', { name: /登录|注册/ }).last().click()
  await p.waitForTimeout(5000)
} catch (e) { console.log('login failed', e.message.split('\n')[0]) }
await shot(p, 'web-account-signed-in')
await go(p, `${W}/web/`, 'web-editor')
await p.waitForTimeout(30000); await shot(p, 'web-editor-later')
await go(p, 'https://case.chengchuan.example/', 'case-portal')
await go(p, 'https://addin.chengchuan.example/office-addin/taskpane.html', 'office-taskpane')
await go(p, 'https://addin.chengchuan.example/wps-addin/install.html', 'wps-install')
// full browser workbench
for (const scheme of ['light', 'dark']) {
  const a = await ctx({ colorScheme: scheme }); const q = await a.newPage()
  await go(q, `${APP}/`, `app-first-${scheme}`)
  try {
    const admin = execSync('/root/aiworkdeck/deploy/self-host/awd-host.sh admin').toString()
    if (scheme === 'light') console.log(admin)
  } catch (e) { console.log(e.message) }
  for (const t of [/^登录$/, /本地|进入|开始使用|跳过/]) { await q.getByText(t).first().click({ timeout: 3000 }).then(() => q.waitForTimeout(3000)).catch(() => {}) }
  await shot(q, `app-second-${scheme}`)
  await a.close()
}
await b.close()
