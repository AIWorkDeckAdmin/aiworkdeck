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
try {
  await p.getByText('设置密码').first().click(); await p.waitForTimeout(2000)
  await shot(p, 'web-set-password')
  await p.locator('input:visible').first().fill('13900001234')
  await p.getByText(/获取验证码|发送验证码/).first().click(); await p.waitForTimeout(3000)
  const out = execSync('/root/aiworkdeck/deploy/self-host/awd-host.sh sms-code').toString(); console.log('sms-code:', out)
  const code = out.match(/"code":"(\d+)"/)[1]
  for (const i of await p.locator('input:visible').all()) {
    const t = await i.getAttribute('type'), ph = (await i.getAttribute('placeholder')) || '', lab = await i.evaluate(e => (e.closest('label') || e.parentElement).innerText)
    if (t === 'checkbox') await i.check().catch(() => {})
    else if (t === 'password') await i.fill('Walk-test-2026!')
    else if (/验证码/.test(ph + lab)) await i.fill(code)
  }
  await p.getByRole('button', { name: /设置|注册|确认|提交|登录/ }).last().click(); await p.waitForTimeout(6000)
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
for (const t of [/^(知道了|跳过|稍后|暂不|关闭引导)/]) await click(t)
await shot(q, 'app-workbench-2')
if (await click(/^新建项目/)) {
  await shot(q, 'app-new-project')
  await q.locator('input:visible').last().fill('澄川测试案').catch(() => {})
  await click(/^(创建|确定|确认|完成)$/); await q.waitForTimeout(5000); await shot(q, 'app-project'); await titles()
}
await click(/^设置/); await shot(q, 'app-settings'); await titles()
if (!/settings/.test(q.url())) { await go(q, `${APP}/#/pages/settings/settings`); await shot(q, 'app-settings-route') }
await click(/^关于/); await shot(q, 'app-about')
await click(/^(外观|界面|通用|主题)/); await shot(q, 'app-appearance')
if (await click(/^(深色|暗色|深色模式)$/)) { await shot(q, 'app-dark'); await go(q, `${APP}/`); await shot(q, 'app-dark-workbench') }
await b.close()
