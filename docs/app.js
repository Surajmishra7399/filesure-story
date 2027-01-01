import { buildStory, fy, dateLabel, money, margin } from './model.js'
import { overview, headline, describe, rowLabel } from './story.js'
import { chart, tableHTML } from './chart.js'

const $ = (id) => document.getElementById(id)
const escape = (value) =>
  String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const paths = {
  code: 'M8 5L2 12l6 7m8-14l6 7-6 7m-3-16l-2 18',
  print: 'M6 8V3h12v5M6 17H3V8h18v9h-3m-12-3h12v7H6zM17 11h1',
  box: 'M12 2L2 7.3v10L12 23l10-5.7v-10zM2 7.3l10 5.4 10-5.4M12 12.7V23M7 4.7l10 5.4v4.2',
  shield: 'M12 2C9 4 6 5 3.5 5v6c0 5 4 9 8.5 11 4.5-2 8.5-6 8.5-11V5C18 5 15 4 12 2zM8.5 12l2.5 2.5 5-5',
  chart: 'M3 3v18h18M6 15l5-6 4 3 6-8',
  table: 'M3 4h18v16H3zM3 10h18M3 15h18M10 4v16',
  book: 'M12 6C9 4 5 4 2 5v14c4-1 7-1 10 1 3-2 6-2 10-1V5c-3-1-7-1-10 1v14',
  filter: 'M3 6h5m4 0h9M3 18h10m4 0h4M8 4h4v4H8zm5 12h4v4h-4z',
  down: 'M6 9l6 6 6-6',
  right: 'M9 6l6 6-6 6',
  close: 'M6 6l12 12M6 18L18 6',
  sort: 'M7 4v16m-4-4l4 4 4-4m6 4V4m-4 4l4-4 4 4',
  calendar: 'M3 5h18v16H3zM3 10h18M7 3v4m10-4v4',
  file: 'M5 2h9l5 5v15H5zM14 2v6h5M9 12h6m-6 4h5',
  clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
  warning: 'M12 3L1 21h22zM12 10v4m0 3v.2',
  arrow: 'M4 12h16m-6-6l6 6-6 6',
}
const icon = (key) =>
  `<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[key]}"/></svg>`
document.querySelectorAll('[data-icon]').forEach((el) => (el.outerHTML = icon(el.dataset.icon)))
let story,
  sourceData,
  disposeChart,
  newest = true,
  example = true
function modal(title, html) {
  $('dialogTitle').textContent = title
  $('body').innerHTML = html
  if (!$('modal').open) $('modal').showModal()
  $('body').scrollTop = 0
}
$('close').onclick = () => $('modal').close()
$('modal').onclick = (e) => {
  if (
    e.target === $('modal') &&
    (e.clientX < $('modal').getBoundingClientRect().left ||
      e.clientX > $('modal').getBoundingClientRect().right)
  )
    $('modal').close()
}
function notesHTML() {
  return (
    `<p>${story.count} source rows · ${story.rows.length} unique included filings · ${story.duplicates} duplicates removed</p>` +
    story.notes
      .map(
        (note) => `<article class="note ${note.warning ? 'attention' : ''}">
    ${icon(note.warning ? 'warning' : 'shield')}<div><h3>${escape(note.title)}</h3><p>${escape(note.detail)}</p></div></article>`,
      )
      .join('') +
    '<p>Events without a financial year use their filing date. Other records use the financial year stated on the form. Figures in the chart are rounded. The table shows full rupees.</p>'
  )
}
function showNotes() {
  modal('Data notes', notesHTML())
}
$('notes').onclick = showNotes
$('source').onclick = () => {
  modal(
    'Source data',
    `<p>${sourceData ? escape(sourceData.company) : 'No data loaded'}</p>
    <div class="sourceActions"><label class="btn primary">Open JSON<input type="file" accept=".json,application/json" id="file"></label>
    <a class="btn" href="./filings.json" download>Download sample</a>
    ${example ? '' : '<button class="btn" id="reset">Restore sample</button>'}</div>
    <p class="fine">Open a JSON file with the same structure as the sample. Up to 2 MB. Files stay in your browser. Reload to restore the sample.</p>
    <p id="error" role="alert"></p>
    <pre>${sourceData ? escape(JSON.stringify(sourceData, null, 2)) : ''}</pre>`,
  )
  $('file').onchange = async (e) => {
    const file = e.target.files[0]
    if (!file) return
    try {
      if (file.size > 2_000_000) throw Error('Choose a JSON file under 2 MB.')
      const data = JSON.parse(await file.text())
      render(data, false)
      $('modal').close()
    } catch (err) {
      $('error').textContent =
        err instanceof SyntaxError ? 'Invalid JSON. Check the sample format and try again.' : err.message
      e.target.value = ''
    }
  }
  if ($('reset'))
    $('reset').onclick = () => {
      $('modal').close()
      load()
    }
}
function setTable(enabled) {
  $('chartBtn').setAttribute('aria-pressed', !enabled)
  $('tableBtn').setAttribute('aria-pressed', enabled)
  $('table').hidden = !enabled
  $('graph').hidden = enabled
}
$('chartBtn').onclick = () => setTable(false)
$('tableBtn').onclick = () => setTable(true)
$('print').onclick = () => window.print()
$('order').onclick = () => {
  newest = !newest
  $('order').querySelector('span').textContent = newest ? 'Newest first' : 'Oldest first'
  drawYears()
}
$('filter').onchange = drawYears
function flagged(y) {
  return y.suspect || y.rows.some((r) => r.loanWarning) || !y.account
}
function matches(y) {
  switch ($('filter').value) {
    case 'issues':
      return flagged(y)
    case 'people':
      return y.rows.some((r) => r.form.startsWith('Director') || r.form === 'Incorporation')
    case 'capital':
      return y.rows.some((r) => r.form.startsWith('Loan') || r.form === 'Share allotment')
    case 'loss':
      return y.account?.profit < 0
    default:
      return true
  }
}
function badge(y) {
  if (y.suspect) return 'Check unit'
  if (y.conflict) return 'Conflict'
  if (!y.account) return 'No accounts'
  if (y.rows.some((r) => r.loanWarning)) return 'Check dates'
  if (y.account.revised) return 'Revised'
  if (y.account.profit < 0) return 'Loss'
  return ''
}
function yearTemplate(y) {
  const prev = story.years[y.year - story.years[0].year - 1]
  const a = y.account,
    tag = badge(y)
  return `<details class="year" data-year="${y.year}">
    <summary><span class="fy">FY ${fy(y.year)}</span>
       <span class="title">${escape(headline(y, prev))}${tag ? `<small class="tag ${flagged(y) ? 'warn' : ''}">${tag}</small>` : ''}</span>
       <span class="qty">${y.rows.length} filing${y.rows.length !== 1 ? 's' : ''}</span>${icon('down')}
    </summary>
    <div class="records">
      ${
        a
          ? `<div class="numbers"><span>Revenue <b>${money(a.revenue)}</b></span><span>${a.profit < 0 ? 'Loss' : 'Profit'} <b>${money(Math.abs(a.profit))}</b></span><span>Net margin <b>${margin(a)}</b></span></div>`
          : `<p>${y.conflict ? 'Conflicting accounts' : 'No accounts filed in this dataset'}. Revenue and profit are unknown.</p>`
      }
      ${y.rows.map((r) => `<article><h3>${escape(rowLabel(r))}</h3><p>${escape(describe(r, y))}</p><button class="link" data-index="${r.index}">View filing ${icon('arrow')}</button></article>`).join('')}
    </div>
  </details>`
}
function drawYears() {
  const years = story.years.filter(matches)
  if (newest) years.reverse()
  $('years').innerHTML =
    years.map(yearTemplate).join('') ||
    '<p class="empty">No years match this filter. <button class="link" id="clear">Show all years</button></p>'
  if ($('clear'))
    $('clear').onclick = () => {
      $('filter').value = 'all'
      drawYears()
    }
}
$('years').onclick = (e) => {
  const b = e.target.closest('button[data-index]')
  if (!b) return
  const raw = sourceData.filings[Number(b.dataset.index)]
  modal(
    'Filing ' + raw.id,
    `<p>Original record · Row ${Number(b.dataset.index) + 1}</p><pre>${escape(JSON.stringify(raw, null, 2))}</pre>`,
  )
}
function render(data, isSample) {
  const result = buildStory(data)
  disposeChart?.()
  story = result
  sourceData = data
  example = isSample
  const { years, rows, incorporation } = story
  document.title = story.company + ' · FileSure'
  $('name').textContent = story.company
  $('meta').innerHTML =
    (incorporation
      ? `<span>${icon('calendar')}Incorporated ${dateLabel(incorporation.date)}</span>`
      : '') +
    `<span>${icon('clock')}${years.length} financial year${years.length === 1 ? '' : 's'}</span><span>${icon('file')}${rows.length} unique filing${rows.length === 1 ? '' : 's'}</span>`
  $('noteCount').textContent = story.notes.length
  const [title, body] = overview(story)
  const noBreak = (text) => text.replace(/(\d) (Cr|L)\b/g, '$1\u00a0$2').replaceAll('–', '\u2060–\u2060')
  $('briefTitle').textContent = noBreak(title)
  $('summary').textContent = noBreak(body)
  $('disclaimer').textContent = story.disclaimer || 'User-provided filings'
  $('filter').value = 'all'
  $('loading').hidden = true
  $('report').hidden = false
  $('print').disabled = false
  setTable(false)
  $('table').innerHTML = tableHTML(years)
  $('printNotes').innerHTML = '<h2>Data notes</h2>' + notesHTML()
  disposeChart = chart(story, showNotes)
  drawYears()
}
async function load() {
  try {
    const res = await fetch('./filings.json')
    if (!res.ok) throw Error('Could not load the sample file.')
    render(await res.json(), true)
  } catch (e) {
    $('loading').hidden = false
    $('loading').textContent =
      'Unable to load the report. ' + e.message + ' Open a valid file using Source data or '
    const retry = document.createElement('button')
    retry.className = 'link'
    retry.textContent = 'try again'
    retry.onclick = load
    $('loading').append(retry)
  }
}
$('print').disabled = true
load()
