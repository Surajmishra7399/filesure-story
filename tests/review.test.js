import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { buildStory, growth } from '../docs/model.js'

const fixture = () => JSON.parse(readFileSync(new URL('../docs/filings.json', import.meta.url)))
const series = (story) =>
  story.years.map(({ year, account, suspect }) => [
    year,
    account?.id,
    account?.revenue,
    account?.profit,
    Boolean(suspect),
  ])

test('a one-field unit change affects only S1239 and adjacent comparisons', () => {
  const input = fixture()
  const original = buildStory(input)
  const altered = structuredClone(input)
  altered.filings.find((r) => r.id === 'S1239').unit = 'crores'
  const comparison = buildStory(altered)
  const withoutTarget = (story) => series(story).filter((row) => row[0] !== 2023)
  assert.deepEqual(withoutTarget(original), withoutTarget(comparison))
  assert.deepEqual(
    series(original).find((r) => r[0] === 2023),
    [2023, 'S1239', 891000, 77000, true],
  )
  assert.deepEqual(
    series(comparison).find((r) => r[0] === 2023),
    [2023, 'S1239', 89100000, 7700000, false],
  )
  assert.equal(growth(original.years.at(-2), original.years.at(-1), 'revenue'), null)
  assert.equal(growth(comparison.years.at(-2), comparison.years.at(-1), 'revenue'), '26.2')
  assert.deepEqual(input, fixture())
})

test('source order cannot change selected accounts or erase the 2020–21 gap', () => {
  const input = fixture()
  const reference = buildStory(input)
  input.filings.reverse()
  const reversed = buildStory(input)
  assert.deepEqual(series(reversed), series(reference))
  assert.equal(reversed.years.find((y) => y.year === 2021).account.id, 'S1171')
  assert.equal(reversed.years.find((y) => y.year === 2020).account, null)
  assert.equal(reversed.rows.length, 18)
})

test('a later filing date alone does not grant revision status', () => {
  const input = fixture()
  delete input.filings.find((r) => r.id === 'S1171').note
  const story = buildStory(input)
  const annual = story.years.find((y) => y.year === 2021)
  assert.equal(annual.account, null)
  assert.equal(annual.conflict, true)
  assert.deepEqual(
    annual.rows.map((r) => r.id),
    ['S1166', 'S1171'],
  )
  assert.ok(story.notes.some((n) => n.title === 'Conflicting accounts' && n.year === 2021))
})
