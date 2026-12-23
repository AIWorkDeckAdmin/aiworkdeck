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
await p.getByText(/^Sign In$/).first().click().catch(e => console.log(e.message.split('\n')[0])); await shot('win-signin')
await p.keyboard.press('Escape'); await p.getByText(/^(×|✕)$/).last().click({ timeout: 3000 }).catch(() => {}); await p.waitForTimeout(1500)
await p.getByText(/^Help$/).first().click().catch(e => console.log(e.message.split('\n')[0])); await shot('win-help')
if (await click(/^About/)) await shot('win-about')
await p.keyboard.press('Escape')
await p.getByTitle(/^Appearance$/).first().click({ timeout: 5000 }).catch(e => console.log(e.message.split('\n')[0])); await p.getByText(/^Dark$/).last().click({ timeout: 5000 }).catch(e => console.log(e.message.split('\n')[0])); await shot('win-dark')
await b.close()
