import { chromium } from 'playwright'
import fs from 'fs'
fs.mkdirSync('shots', { recursive: true })
const b = await chromium.connectOverCDP('http://127.0.0.1:9222')
const pages = () => b.contexts().flatMap(c => c.pages()).filter(p => !p.url().startsWith('devtools'))
let p
for (let i = 0; i < 60; i++) { p = pages().find(x => /^(https?|file|app)/.test(x.url()) && !/splash/.test(x.url())); if (p) break; await new Promise(r => setTimeout(r, 2000)) }
const shot = async (n) => {
  await p.waitForTimeout(3000)
  for (const [i, x] of pages().entries()) {
    await x.screenshot({ path: `shots/${n}${i ? '-w' + i : ''}.png`, timeout: 15000 }).catch(() => {})
    const t = await x.evaluate(() => document.body.innerText).catch(() => '')
    fs.writeFileSync(`shots/${n}${i ? '-w' + i : ''}.txt`, `${x.url()}\n${await x.title()}\n${t}`)
    console.log('SHOT', n, x.url(), t.slice(0, 700).replace(/\n/g, ' / '))
  }
}
await p.waitForTimeout(20000); await shot('win-1-first')
const click = async (re) => { for (const l of [p.getByTitle(re), p.getByText(re)]) for (const el of (await l.all()).reverse()) if (await el.isVisible().catch(() => false)) { await el.click({ timeout: 3000 }).catch(() => {}); await p.waitForTimeout(3000); console.log('clicked', re); return true } console.log('not found', re); return false }
let n = 2
for (const re of [/^(同意|同意并继续|知道了|Agree.*)$/, /^(跳过|稍后|暂不登录|先不登录|本地使用|进入工作台|开始使用|直接使用|Skip.*|Continue without.*)/, /^(跳过|稍后|暂不|开始使用|进入)/]) if (await click(re)) await shot(`win-${n++}`)
await p.getByTitle(/^(设置|Settings)$/).first().click({ timeout: 5000 }).catch(e => console.log('no settings button', e.message.split('\n')[0])); await p.waitForTimeout(1500); await shot('win-menu')
await click(/^(设置|Settings)$/); await shot('win-settings')
if (await click(/^(关于|About)/)) await shot('win-about')
if (await click(/^(账户|账号|Account)/)) await shot('win-account')
await click(/^外观$/); await click(/^深色$/); await shot('win-dark')
await b.close()
