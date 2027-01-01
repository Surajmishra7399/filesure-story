const { chromium } = require('playwright')
const assert = require('node:assert/strict')
;(async () => {
  const browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || undefined,
    args: ['--disable-gpu', '--disable-gpu-compositing'],
    headless: true,
  })
  try {
    const page = await browser.newPage()
    const errors = []
    page.setDefaultTimeout(5500)
    page.on('pageerror', (e) => {
      console.log(e)
      errors.push(e.message)
    })
    const local = !process.argv.includes('--live')
    const base = local ? 'https://story.test/' : 'https://surajmishra7399.github.io/filesure-story/'
    if (local)
      await page.route('https://story.test/**', (route) =>
        route.fulfill({
          path: 'docs/' + (new URL(route.request().url()).pathname.slice(1) || 'index.html'),
        }),
      )
    const open = async (path) => {
      const r = await page.goto(base + path, { timeout: 20000 })
      assert.equal(r.status(), 200)
    }
    const text = (id) => page.locator(id).innerText()
    const click = (id) => page.locator(id).click()
    await open('')
    await page.waitForSelector('#years .year')
    assert.equal(await page.locator('.year').count(), 9)
    assert.match(await text('h1'), /Tarangini/)
    await page.locator('.hit').nth(7).hover()
    assert.match(await text('.tip'), /Check unit/)
    await click('#tableBtn')
    assert.match(await text('tbody'), /11,24,60,000/)
    assert.match(await text('tbody'), /8,91,000/)
    await click('#chartBtn')
    await click('[data-key="revenue"]')
    assert.equal(await page.locator('[data-key="revenue"]').getAttribute('aria-pressed'), 'false')
    await click('[data-key="revenue"]')
    await click('#notes')
    assert.equal(await page.locator('#body .note').count(), 7)
    await page.keyboard.press('Escape')
    await click('#order')
    assert.match(await page.locator('.year').first().innerText(), /2016/)
    await page.selectOption('#filter', 'people')
    assert.equal(await page.locator('.year').count(), 2)
    await click('[data-year="2020"] summary')
    assert.match(await text('[data-year="2020"]'), /Farah Khan/)
    await click('[data-year="2020"] article:first-of-type button')
    assert.match(await text('#body pre'), /Arvind Rao/)
    await click('#close')
    await page.selectOption('#filter', 'all')
    for (const width of [320, 390, 415, 768, 825, 1024, 1366]) {
      await page.setViewportSize({ width, height: 800 })
      await page.waitForFunction(() => {
        const plot = document.querySelector('#plot')
        return plot.querySelector('svg')?.viewBox.baseVal.width === plot.clientWidth
      })
      // The latest-period heading also contains "24". Check the flagged axis label itself.
      const flags = await page.locator('#plot text.flagText').allTextContents()
      assert.equal(flags.length, 1, 'The FY24 warning label must be present at width ' + width)
      assert.match(flags[0], /^(?:FY|’)24$/)
      assert.equal(await page.evaluate(() => document.body.scrollWidth), width)
    }
    await page.setViewportSize({ width: 320, height: 800 })
    await click('#source')
    const choose = (content) =>
      page.setInputFiles('#file', {
        name: 'test.json',
        mimeType: 'application/json',
        buffer: Buffer.from(content),
      })
    await choose('bad')
    await page.waitForSelector('#error:visible')
    assert.match(await text('#error'), /Invalid JSON/)
    await choose('{"company":"Test","filings":[]}')
    await page.waitForFunction(() => document.querySelector('#error').innerText.includes('No filings'))
    const data = require('../docs/filings.json')
    data.company = 'X'.repeat(500) + '<div id="fake">'
    data.filings[0].directors = ['Long'.repeat(500)]
    await choose(JSON.stringify(data))
    await page.waitForSelector('#modal', { state: 'hidden' })
    assert.equal(await page.locator('#fake').count(), 0)
    await click('[data-year="2016"] summary')
    assert.equal(await page.evaluate(() => document.body.scrollWidth), 320)
    await click('#source')
    await click('#reset')
    await page.waitForFunction(() => document.querySelector('h1').innerText.includes('Tarangini'))
    console.log(
      'PASS report, chart, table, notes, order, filters, original, mobile, malformed, empty, long text, restore',
    )
    await page.setViewportSize({ width: 1280, height: 810 })
    // Supply test streams only. These do not open devices or request screen access.
    await page.addInitScript(() => {
      const devices = navigator.mediaDevices
      let handle
      const create = () => {
        const c = document.createElement('canvas')
        c.width = 480
        c.height = 270
        const ctx = c.getContext('2d')
        setInterval(() => {
          ctx.fillStyle = 'navy'
          ctx.fillRect(0, 0, 480, 270)
          ctx.fillStyle = 'white'
          ctx.fillText(Date.now(), 5, 50)
        }, 60)
        return c.captureStream(15)
      }
      devices.setCaptureHandleConfig = (o) => (handle = o.handle)
      devices.getUserMedia = async () => {
        const ctx = new AudioContext(),
          dest = ctx.createMediaStreamDestination()
        const track = ctx.createConstantSource()
        track.offset.value = 0
        track.connect(dest)
        track.start()
        const stream = create()
        stream.addTrack(dest.stream.getAudioTracks()[0])
        return stream
      }
      devices.getDisplayMedia = async () => {
        const stream = create()
        stream.getVideoTracks()[0].getCaptureHandle = () => ({ handle })
        return stream
      }
    })
    await open('record.html')
    await page.waitForSelector('#setupMedia')
    await page.frameLocator('iframe').locator('#years .year').first().waitFor()
    await click('#setupMedia')
    await click('#record')
    await page.waitForTimeout(1800)
    await click('#move')
    await click('#stop')
    await page.waitForSelector('#finish')
    await page.waitForFunction(() => document.querySelector('#playback').readyState > 0)
    const info = await page.evaluate(async () => {
      const blob = await (await fetch(document.querySelector('#save').href)).blob()
      return [blob.size, blob.type, document.querySelector('#playback').videoWidth]
    })
    assert.ok(info[0] > 0 && info[2] === 480)
    const dl = page.waitForEvent('download')
    await click('#save')
    console.log('PASS simulated recorder, playback and download', info, (await dl).suggestedFilename())
    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
  }
})()
