import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { buildStory, exact, money, margin, growth } from '../docs/model.js'
import { headline, overview } from '../docs/story.js'

const data = JSON.parse(readFileSync(new URL('../docs/filings.json', import.meta.url)))
const story = buildStory(data)
const year = (start) => story.years.find((y) => y.year === start)
const record = (id) => data.filings.find((r) => r.id === id)
const custom = (...filings) => buildStory({ company: 'Example', filings })

test('covers every financial year without counting duplicate S1081 twice', () => {
  assert.equal(story.count, 19)
  assert.equal(story.rows.length, 18)
  assert.equal(story.years.length, 9)
  const y = year(2018)
  assert.deepEqual(
    y.rows.map((r) => r.id),
    ['S1077', 'S1081'],
  )
  assert.equal(y.account.date, '2019-10-29')
  assert.equal(y.account.revenue, 21470000)
  assert.equal(story.notes.length, 7)
})
test('uses rupees for all units and preserves losses', () => {
  assert.deepEqual(
    story.years.map((y) => y.account?.revenue ?? null),
    [1840000, 9640000, 21470000, 19830000, null, 41290000, 63800000, 891000, 112460000],
  )
  assert.deepEqual(
    story.years.map((y) => y.account?.profit ?? null),
    [-310000, 410000, 1820000, -2260000, null, 2980000, 5400000, 77000, 10230000],
  )
  assert.equal(exact(-310000), '−₹3,10,000')
  assert.equal(margin(year(2024).account), '9.1%')
  assert.equal(money(0), '₹0')
})
test('gap is not a zero. Both directors remain visible, even on the same day', () => {
  const y = year(2020)
  assert.equal(y.account, null)
  assert.deepEqual(
    y.rows.map((r) => r.raw.name),
    ['Arvind Rao', 'Farah Khan'],
  )
  assert.equal(year(2019).account.id, 'S1129')
  assert.equal(growth(y, year(2021), 'revenue'), null)
})
test('repayment before registration is flagged, never silently reordered', () => {
  const loans = year(2019).rows.filter((r) => r.loanWarning)
  assert.deepEqual(
    loans.map((r) => r.id),
    ['S1190', 'S1102'],
  )
  assert.match(story.notes.find((n) => n.title.includes('Loan')).detail, /balance is unknown/)
})
test('revision wins regardless of input order. Original remains accessible', () => {
  assert.equal(year(2021).rows.length, 2)
  assert.equal(year(2021).account.id, 'S1171')
  assert.equal(custom(record('S1171'), record('S1166')).years[0].account.profit, 2980000)
  assert.equal(custom(record('S1166'), { ...record('S1171'), note: '' }).years[0].account, null)
})
test('suspect unit is retained and neither neighbouring change is promoted', () => {
  assert.equal(year(2023).suspect, true)
  assert.equal(growth(year(2022), year(2023), 'revenue'), null)
  assert.equal(growth(year(2023), year(2024), 'revenue'), null)
  assert.doesNotMatch(headline(year(2024), year(2023)), /%/)
  assert.match(overview(story)[0], /₹1.02 Cr/)
})
test('invalid or empty inputs fail helpfully', () => {
  for (const data of [null, {}, { company: ' ', filings: [] }, { company: 'Company', filings: [] }]) {
    assert.throws(() => buildStory(data), /company|No filings/)
  }
  for (const override of [
    { filed: '2019-02-29' },
    { unit: 'USD' },
    { unit: 'constructor' },
    { profit: null },
    { financial_year: '2024-22' },
    { revenue: '1' },
  ]) {
    assert.throws(() => custom({ ...record('S1042'), ...override }), /No usable/)
  }
  assert.throws(() => custom(...Array(10001).fill(record('S1042'))), /10,000/)
})
test('does not mutate source, skip valid rows or silently choose conflicting IDs', () => {
  const rows = [record('S1042'), null, record('S1014'), { ...record('S1042'), profit: 2 }]
  const copy = structuredClone(rows)
  const result = custom(...rows)
  assert.deepEqual(copy, rows)
  assert.equal(result.rows.length, 1)
  assert.ok(result.notes.some((n) => n.title === 'Conflicting ID'))
  assert.ok(result.notes.some((n) => n.title === 'Excluded rows'))
})
test('March and April fall in consecutive financial years. Non-financial files still render', () => {
  const r = record('S1131')
  const result = custom(
    { ...r, id: 'March', filed: '2024-03-31' },
    { ...r, id: 'April', filed: '2024-04-01' },
  )
  assert.deepEqual(
    result.years.map((y) => y.year),
    [2023, 2024],
  )
  assert.match(overview(result)[0], /No accounts/)
})
