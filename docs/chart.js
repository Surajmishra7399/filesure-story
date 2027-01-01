import { fy, money, margin, exact } from './model.js'

const series = ['revenue', 'profit']
const label = { revenue: 'Revenue', profit: 'Profit' }
const shortFY = (year) => 'FY' + String(year + 1).slice(-2)
const dot = (key) => `<span class="dot ${key}"></span>`

export function tableHTML(years) {
  return `<div class="scrollTable" tabindex="0"><table><caption>Amounts in rupees · Net margin = profit ÷ revenue</caption>
    <thead><tr><th>FY</th><th>Revenue</th><th>Profit</th><th>Margin</th></tr></thead>
    <tbody>${years.map(({ year, account: a, suspect }) => `<tr class="${suspect ? 'warning' : ''}"><th scope="row">${fy(year)}${suspect ? ' *' : ''}</th><td>${exact(a?.revenue)}</td><td class="${a?.profit < 0 ? 'negative' : ''}">${exact(a?.profit)}</td><td>${margin(a)}</td></tr>`).join('')}</tbody>
    </table></div>${years.some((y) => y.suspect) ? '<p class="fine">* Unusual figure shown as filed. Check Data notes.</p>' : ''}`
}
function divisions(lo, hi) {
  const raw = (hi - lo || 1) / 4
  const factor = 10 ** Math.floor(Math.log10(raw))
  const step = Math.max(1, [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((x) => x * factor >= raw) * factor)
  const min = Math.floor(lo / step) * step
  const max = Math.ceil(hi / step) * step || (min ? 0 : step)
  const ticks = []
  for (let i = 0; i <= Math.round((max - min) / step); i++) ticks.push(min + i * step)
  return { min, max, ticks }
}

export function chart(story, showNotes) {
  const { years } = story
  const plot = document.querySelector('#plot')
  const metrics = document.querySelector('#metrics')
  const legend = document.querySelector('#legend')
  const last = years.findLast((y) => y.account)
  const fields = new Set(series)
  if (!last) {
    metrics.innerHTML = legend.innerHTML = ''
    plot.innerHTML = '<p class="empty">No usable accounts for this period.</p>'
    return () => {}
  }
  metrics.innerHTML =
    series
      .map(
        (key) => `<button data-key="${key}" aria-pressed="true" title="Toggle ${key} series">
    <span>${dot(key)}${label[key]}</span><strong>${money(last.account[key])}</strong></button>`,
      )
      .join('') + `<div class="period">FY ${fy(last.year)}<span>Latest accounts</span></div>`
  legend.innerHTML =
    '<span>Year ending March</span>' +
    (years.some((y) => !y.account) ? '<button><i class="gap"></i> No accounts</button>' : '') +
    (years.some((y) => y.suspect) ? '<button><i class="amber"></i> Verify unit</button>' : '')
  legend.querySelectorAll('button').forEach((b) => (b.onclick = showNotes))
  metrics.querySelectorAll('button').forEach(
    (button) =>
      (button.onclick = () => {
        const key = button.dataset.key
        if (fields.has(key) && fields.size > 1) fields.delete(key)
        else if (!fields.has(key)) fields.add(key)
        else series.forEach((k) => fields.add(k))
        metrics
          .querySelectorAll('button')
          .forEach((b) => b.setAttribute('aria-pressed', fields.has(b.dataset.key)))
        draw()
      }),
  )

  function draw() {
    if (!plot.clientWidth) return
    const values = years.flatMap((y) => (y.account ? [...fields].map((key) => y.account[key]) : []))
    const { ticks, min, max } = divisions(Math.min(0, ...values), Math.max(0, ...values))
    const scale = Math.max(max, -min) >= 1e7 ? 1e7 : Math.max(max, -min) >= 1e5 ? 1e5 : 1
    const unit = scale === 1e7 ? 'Cr' : scale === 1e5 ? 'L' : ''
    const w = plot.clientWidth,
      h = plot.clientHeight
    const small = w < 500
    const tickLabel = (n) =>
      n === 0 ? '₹0' : `${n < 0 ? '−' : ''}₹${+(Math.abs(n) / scale).toFixed(4)}${unit}`
    const left = Math.min(w * 0.32, Math.max(...ticks.map((v) => tickLabel(v).length)) * 6.5 + 10)
    const right = w - 17,
      bottom = h - 29
    const stride = (right - left) / Math.max(1, years.length - 1)
    const x = (i) => (years.length > 1 ? left + i * stride : (left + right) / 2)
    const y = (v) => 12 + ((max - v) / (max - min)) * (bottom - 12)
    const compact = small && stride < 35
    const skip = Math.max(1, Math.ceil((compact ? 20 : small ? 34 : 46) / stride))
    const parts = [
      `<defs>${series.map((key) => `<linearGradient id="fill-${key}" gradientUnits="userSpaceOnUse" x2="0" y1="12" y2="${y(0)}"><stop stop-color="var(--${key})" stop-opacity=".20"/><stop offset="1" stop-color="var(--${key})" stop-opacity=".035"/></linearGradient>`).join('')}
       <pattern id="stripe" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0v6" stroke="#dde1eb" stroke-width="2"/></pattern></defs>`,
    ]
    ticks.forEach((v) =>
      parts.push(
        `<text x="${left - 11}" y="${y(v) + 4}" text-anchor="end">${tickLabel(v)}</text><path d="M${left} ${y(v)}H${right}" stroke="${v === 0 ? '#bfc7db' : '#e0e4ef'}" stroke-dasharray="${v === 0 ? '0' : '3 4'}"/>`,
      ),
    )
    years.forEach((item, i) => {
      const px = x(i)
      if (!item.account) {
        const width = Math.min(stride * 0.75, 48)
        parts.push(
          `<rect x="${px - width / 2}" y="10" width="${width}" height="${bottom - 10}" rx="4" fill="url(#stripe)"/>`,
        )
      }
      if (i === years.length - 1 || (i % skip === 0 && i <= years.length - 1 - skip))
        parts.push(
          `<text x="${px}" y="${h - 5}" text-anchor="middle" class="${item.suspect ? 'flagText' : ''}">${compact ? '’' + shortFY(item.year).slice(2) : shortFY(item.year)}</text>`,
        )
    })
    for (const key of series.filter((k) => fields.has(k))) {
      const line = `var(--${key})`
      const dots = []
      years.forEach((item, i) => {
        if (!item.account) return
        const px = x(i),
          py = y(item.account[key]),
          prev = years[i - 1]
        if (prev?.account) {
          const preY = y(prev.account[key])
          const edge = `M${x(i - 1)} ${preY}L${px} ${py}`
          const caution = item.suspect || prev.suspect
          if (!caution)
            parts.push(
              `<path d="${edge}V${y(0)}H${x(i - 1)}Z" fill="url(#fill-${key})" opacity="${key === 'profit' ? '.5' : '1'}"/>`,
            )
          parts.push(
            `<path d="${edge}" fill="none" stroke="${line}" stroke-width="2.6" stroke-linecap="round" ${caution ? 'stroke-dasharray="5 5"' : ''}/>`,
          )
        }
        const r = Math.max(1, Math.min(4, stride * 0.16))
        dots.push(
          `<circle cx="${px}" cy="${py}" r="${r}" fill="white" stroke="${line}" stroke-width="2.5"/>`,
        )
        if (item.suspect)
          dots.push(
            `<circle cx="${px}" cy="${py}" r="8.5" fill="none" stroke="#ed9e24" stroke-width="2"/>`,
          )
      })
      parts.push(...dots)
    }
    plot.innerHTML = `<svg viewBox="0 0 ${w} ${h}" aria-hidden="true">${parts.join('')}</svg><div class="guide" hidden></div><div class="tip" hidden></div>`
    const tip = plot.querySelector('.tip'),
      guide = plot.querySelector('.guide')
    function hide() {
      tip.hidden = guide.hidden = true
    }
    function show(i) {
      const item = years[i]
      tip.innerHTML = `<b>FY ${fy(item.year)}</b>${
        item.account
          ? series
              .map((k) => `<div>${dot(k)}${label[k]} <strong>${money(item.account[k])}</strong></div>`)
              .join('')
          : '<div>No usable accounts</div>'
      }${item.suspect ? '<small>Check unit · shown as filed</small>' : ''}`
      tip.hidden = guide.hidden = false
      guide.style.left = x(i) + 'px'
      tip.style.left =
        Math.min(
          w - tip.offsetWidth,
          Math.max(0, x(i) > w / 2 ? x(i) - tip.offsetWidth - 10 : x(i) + 10),
        ) + 'px'
    }
    years.forEach((item, i) => {
      const button = document.createElement('button')
      button.className = 'hit'
      button.style.left = x(i) - stride / 2 + 'px'
      button.style.width = stride + 'px'
      button.setAttribute(
        'aria-label',
        `FY ${fy(item.year)}. ${item.account ? `Revenue ${exact(item.account.revenue)}, profit ${exact(item.account.profit)}` : 'No accounts'}${item.suspect ? '. Check unit' : ''}`,
      )
      button.onfocus = button.onpointerenter = button.onclick = () => show(i)
      button.onblur = hide
      button.onkeydown = (e) => {
        if (e.key === 'Escape') hide()
      }
      plot.append(button)
    })
    plot.onpointerleave = hide
  }
  const observer = new ResizeObserver(draw)
  observer.observe(plot)
  draw()
  return () => observer.disconnect()
}
