import { fy, money, growth, margin, dateLabel } from './model.js'

export function overview(story) {
  const points = story.years.filter((y) => y.account)
  if (!points.length)
    return [
      'No accounts available',
      'The timeline shows the available company records. Revenue and profit need an accounts filing.',
    ]
  const first = points[0],
    last = points.at(-1),
    a = last.account
  const p = a.profit
  const heading =
    p > 0 && first.account.profit < 0
      ? `From a ${money(-first.account.profit)} loss to ${money(p)} in profit`
      : `${money(a.revenue)} in revenue for FY ${fy(last.year)}`
  const dip = points.find((y, i) => i > 0 && y.account.profit < 0 && points[i - 1].account.profit > 0)
  let body = ''
  if (points.length > 1) {
    body = `Revenue ${a.revenue > first.account.revenue ? 'grew' : a.revenue < first.account.revenue ? 'fell' : 'moved'} from ${money(first.account.revenue)} in ${fy(first.year)} to ${money(a.revenue)} in ${fy(last.year)}. `
  }
  if (dip && p > 0)
    body += `After another loss in ${fy(dip.year)}, the company returned to profit by ${fy(points.find((y) => y.year > dip.year && y.account.profit > 0).year)}. `
  if (a.revenue > 0) body += `Its ${fy(last.year)} net margin was ${margin(a)}.`
  else body += `Reported profit was ${money(p)}.`
  return [heading, body]
}

export function headline(item, prev) {
  const a = item.account
  const has = (form) => item.rows.some((r) => r.form === form)
  if (has('Incorporation')) return 'The company was founded'
  if (item.suspect) return 'Reported sales fell sharply. The unit needs checking'
  if (item.conflict) return 'Accounts disagree for this year'
  if (has('Director left') && has('Director joined'))
    return 'The board changed' + (!a ? ' during a gap in accounts' : '')
  if (has('Share allotment'))
    return `Share allotment raised ${money(item.rows.find((r) => r.form === 'Share allotment').raw.raised_inr)}`
  if (!a) return item.rows.length ? 'Company updates without accounts' : 'No filings available'
  if (a.profit < 0 && prev?.account?.profit >= 0)
    return `The company slipped to a ${money(-a.profit)} loss`
  if (a.profit > 0 && prev?.account?.profit < 0) return 'The company turned a profit'
  if (a.revised) return 'The company filed revised accounts'
  if (a.profit >= 1e7 && prev?.account?.profit < 1e7 && !prev.suspect) return 'Profit crossed ₹1 crore'
  const change = growth(prev, item, 'revenue')
  if (change && +change !== 0)
    return `Revenue ${+change > 0 ? 'rose' : 'fell'} ${Math.abs(+change)}% to ${money(a.revenue)}`
  if (a.profit > 0) return `Profit reached ${money(a.profit)} on ${money(a.revenue)} in sales`
  return `Reported revenue was ${money(a.revenue)}`
}

export function describe(row, item) {
  const r = row.raw
  switch (row.form) {
    case 'Incorporation':
      return `${r.directors.join(' and ') || 'No named directors'} at incorporation. Starting capital was ${money(r.capital_inr)}.`
    case 'Director joined':
      return `${r.name} joined the board.`
    case 'Director left':
      return `${r.name} left the board.`
    case 'Share allotment':
      return `The company issued ${r.shares.toLocaleString('en-IN')} shares and raised ${money(r.raised_inr)}.`
    case 'Annual return':
      return `The return lists ${r.shareholders} shareholder${r.shareholders === 1 ? '' : 's'}.`
    case 'Loan registered':
    case 'Loan repaid':
      return (
        `${row.form === 'Loan registered' ? 'Registered a loan from' : 'Reported repayment to'} ${r.lender} for ${money(r.amount_inr)}.` +
        (row.loanWarning ? ' The dates conflict. The outstanding balance is unclear.' : '')
      )
    case 'Accounts': {
      const status = item.conflict
        ? 'Conflicting figures. Excluded. '
        : row !== item.account
          ? 'Replaced by the revision. '
          : row.revised
            ? 'Revised figures used. '
            : ''
      return (
        status +
        `Revenue of ${money(row.revenue)} and ${row.profit < 0 ? 'a loss' : 'profit'} of ${money(Math.abs(row.profit))}.` +
        (item.suspect ? ' The filing says ' + r.unit + '. Please verify the unit.' : '')
      )
    }
  }
}
export function rowLabel(row) {
  return `${row.form} · ${dateLabel(row.date)} · ${row.id}`
}
