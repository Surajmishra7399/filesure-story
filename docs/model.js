// All calculations use integer INR. Keep source rows intact for inspection.
const factors = new Map([
  ['rupees', 1],
  ['lakhs', 100_000],
  ['crores', 10_000_000],
])
const present = (v) => typeof v === 'string' && v.trim().length > 0
const count = (n) => Number.isSafeInteger(n) && n >= 0
const required = (ok, message) => {
  if (!ok) throw Error(message)
}
export const fy = (start) => `${start}–${String(start + 1).slice(-2)}`
export const exact = (n) =>
  n == null ? '—' : (n < 0 ? '−' : '') + '₹' + Math.abs(n).toLocaleString('en-IN')
export function money(n) {
  if (n == null) return '—'
  const v = Math.abs(n)
  if (v < 100_000) return exact(n)
  const [scale, label] = v >= 1e7 ? [1e7, 'Cr'] : [1e5, 'L']
  return (n < 0 ? '−' : '') + '₹' + (v / scale).toFixed(2) + ' ' + label
}
export function dateLabel(iso) {
  return new Date(iso + 'T00:00:00Z').toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })
}
function parseDate(raw) {
  required(present(raw), 'Missing filing date')
  const iso = raw.trim().replace(/^(\d\d)\/(\d\d)\/(\d{4})$/, '$3-$2-$1')
  const date = new Date(iso + 'T00:00:00Z')
  required(
    /^\d{4}-\d\d-\d\d$/.test(iso) && Number.isFinite(+date) && date.toISOString().slice(0, 10) === iso,
    'Invalid filing date',
  )
  return iso
}
function normalize(raw, index) {
  required(raw && present(raw.id) && present(raw.form), 'Missing ID or form')
  const id = raw.id.trim(),
    form = raw.form.trim()
  const date = parseDate(raw.filed)
  const filedYear = Number(date.slice(0, 4)) - (Number(date.slice(5, 7)) < 4 ? 1 : 0)
  let year = filedYear
  if (raw.financial_year != null) {
    required(
      typeof raw.financial_year === 'string' && /^\d{4}-\d\d$/.test(raw.financial_year),
      'Invalid financial year',
    )
    year = Number(raw.financial_year.slice(0, 4))
    required(fy(year).replace('–', '-') === raw.financial_year, 'Inconsistent financial year')
  } else {
    required(!['Accounts', 'Annual return'].includes(form), 'Missing reporting year')
  }
  required(year >= 1800 && year <= 2200, 'Year outside the supported range')
  const row = { id, form, date, year, raw, index }
  switch (form) {
    case 'Accounts': {
      const factor = factors.get(raw.unit)
      required(factor, 'Unrecognised unit')
      for (const metric of ['revenue', 'profit']) {
        const num = raw[metric]
        required(
          Number.isFinite(num) && Number.isSafeInteger(Math.round(num * factor)),
          'Invalid ' + metric,
        )
        row[metric] = Math.round(num * factor)
      }
      row.revised = typeof raw.note === 'string' && /\brevised\b/i.test(raw.note)
      break
    }
    case 'Annual return':
      required(count(raw.shareholders), 'Invalid shareholder count')
      break
    case 'Incorporation':
      required(
        count(raw.capital_inr) && Array.isArray(raw.directors) && raw.directors.every(present),
        'Incomplete incorporation',
      )
      break
    case 'Share allotment':
      required(count(raw.shares) && count(raw.raised_inr), 'Invalid allotment')
      break
    case 'Loan registered':
    case 'Loan repaid':
      required(count(raw.amount_inr) && present(raw.lender), 'Missing loan details')
      break
    case 'Director joined':
    case 'Director left':
      required(present(raw.name), 'Missing director')
      break
    default:
      throw Error('Unrecognised form')
  }
  return row
}
// Compare the payload after normalising date spelling and object key order.
function signature(row) {
  const obj = { ...row.raw, filed: row.date, id: row.id }
  return JSON.stringify(
    Object.keys(obj)
      .sort()
      .map((k) => [k, obj[k]]),
  )
}
const byDate = (a, b) => a.date.localeCompare(b.date) || a.index - b.index
function resolveAccounts(annual, add) {
  const accounts = annual.rows.filter((r) => r.form === 'Accounts')
  const last = accounts.at(-1)
  if (accounts.length === 1) annual.account = last
  if (accounts.length > 1) {
    const ids = accounts.map((r) => r.id).join(', ')
    if (last.revised && last.date > accounts.at(-2).date) {
      annual.account = last
      const first = accounts[0]
      add(
        'Revised accounts',
        `FY ${fy(annual.year)} · ${ids}. The later revision on ${dateLabel(last.date)} replaces the original. Revenue changed from ${money(first.revenue)} to ${money(last.revenue)} and profit from ${money(first.profit)} to ${money(last.profit)}. Only the revision is plotted.`,
        annual.year,
      )
    } else {
      annual.conflict = true
      add(
        'Conflicting accounts',
        `${ids} cover FY ${fy(annual.year)} without a clear latest revision. No figures selected.`,
        annual.year,
        true,
      )
    }
  }
  if (!accounts.length)
    add(
      'Missing accounts',
      `No accounts for FY ${fy(annual.year)}. The chart leaves a gap. Other filings are still shown, and no zero or estimate is substituted.`,
      annual.year,
    )
}
function checkLoans(rows, add) {
  const registered = new Map()
  for (const row of rows) {
    if (row.form !== 'Loan registered') continue
    const key = JSON.stringify([row.raw.lender, row.raw.amount_inr])
    if (!registered.has(key)) registered.set(key, row)
  }
  for (const row of rows) {
    if (row.form !== 'Loan repaid') continue
    const match = registered.get(JSON.stringify([row.raw.lender, row.raw.amount_inr]))
    if (match && row.date < match.date) {
      row.loanWarning = match.loanWarning = true
      add(
        'Loan dates out of order',
        `${row.id} records repayment on ${dateLabel(row.date)}, before registration on ${dateLabel(match.date)} (${match.id}). Both name ${row.raw.lender} and ${money(row.raw.amount_inr)}. No loan ID links them. Both dates are preserved and the balance is unknown.`,
        row.year,
        true,
      )
    }
  }
}
export function buildStory(data) {
  required(
    present(data?.company) && Array.isArray(data.filings),
    'Expected a company name and a filings array.',
  )
  required(data.filings.length, 'No filings yet. Add at least one filing to see a story.')
  required(data.filings.length <= 10000, 'Please choose a file with up to 10,000 rows.')
  const notes = [],
    groups = new Map(),
    rows = [],
    skipped = []
  const add = (title, detail, year, warning = false) => notes.push({ title, detail, year, warning })
  let converted = 0,
    duplicates = 0
  data.filings.forEach((raw, index) => {
    try {
      const row = normalize(raw, index)
      if (row.date !== raw.filed) converted++
      if (!groups.has(row.id)) groups.set(row.id, [])
      groups.get(row.id).push(row)
    } catch (e) {
      skipped.push(`Row ${index + 1} · ${e.message}`)
    }
  })
  for (const [id, group] of groups) {
    const row = group[0]
    if (group.length > 1) {
      if (new Set(group.map(signature)).size !== 1) {
        add(
          'Conflicting ID',
          `${id} has different contents across ${group.length} records. All copies excluded.`,
          null,
          true,
        )
        continue
      }
      duplicates += group.length - 1
      add(
        'Duplicate filing',
        `${id} occurs ${group.length} times with identical data after date normalisation. Counted once on ${dateLabel(row.date)}.`,
        row.year,
      )
    }
    rows.push(row)
  }
  required(
    rows.length,
    'No usable filings. Check IDs, dates, financial years, forms and amounts.' +
      (skipped.length ? ' ' + skipped[0] : ''),
  )
  if (converted)
    add(
      'Date formats',
      `Converted ${converted} filing date${converted === 1 ? '' : 's'} from DD/MM/YYYY to YYYY-MM-DD. Financial years run April to March. Accounts and returns use their stated year even when filed later.`,
    )
  if (skipped.length) add('Excluded rows', skipped.join(' · '), null, true)
  rows.sort(byDate)
  const units = new Set(rows.filter((r) => r.form === 'Accounts').map((r) => r.raw.unit))
  if (units.size > 1)
    add(
      'Mixed units',
      'Converted each amount to rupees before comparison. One lakh is ₹1,00,000 and one crore is ₹1,00,00,000. Negative profit means a loss.',
    )
  checkLoans(rows, add)
  const grouped = new Map()
  for (const row of rows) {
    if (!grouped.has(row.year)) grouped.set(row.year, [])
    grouped.get(row.year).push(row)
  }
  const min = Math.min(...grouped.keys()),
    max = Math.max(...grouped.keys())
  const years = Array.from({ length: max - min + 1 }, (_, i) => {
    const year = min + i
    const annual = { year, rows: grouped.get(year) || [], account: null }
    resolveAccounts(annual, add)
    return annual
  })
  for (let i = 1; i < years.length - 1; i++) {
    const prev = years[i - 1].account,
      item = years[i],
      next = years[i + 1].account
    const a = item.account
    if (!a || !prev || !next || a.revenue <= 0) continue
    if (Math.min(prev.revenue, next.revenue) > 10 * a.revenue) {
      item.suspect = true
      add(
        'Unusual revenue drop',
        `${a.id} reports ${a.raw.revenue} ${a.raw.unit} revenue and ${a.raw.profit} ${a.raw.unit} profit for FY ${fy(item.year)}. Revenue sits between ${money(prev.revenue)} and ${money(next.revenue)} in adjacent years. This may be a unit error. Both values stay as filed, and growth comparisons across this point are suppressed.`,
        item.year,
        true,
      )
    }
  }
  notes.sort((a, b) => Number(b.warning) - Number(a.warning))
  return {
    company: data.company.trim(),
    years,
    notes,
    rows,
    duplicates,
    count: data.filings.length,
    disclaimer: present(data.note) ? data.note : '',
    incorporation: rows.find((r) => r.form === 'Incorporation'),
  }
}
export function margin(a) {
  return a?.revenue > 0 ? ((a.profit / a.revenue) * 100).toFixed(1) + '%' : '—'
}
export function growth(previous, current, key) {
  const before = previous?.account?.[key],
    now = current?.account?.[key]
  if (previous?.suspect || current?.suspect || !(before > 0) || now == null || now < 0) return null
  return (((now - before) / before) * 100).toFixed(1)
}
