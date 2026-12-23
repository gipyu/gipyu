import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
import test from 'node:test'
import { models } from '../web/src/lab/recommend'

test('Model selection example prints the four fixture choices and their download sizes', () => {
  const output = execFileSync(process.execPath, ['--import', 'tsx', 'examples/model-choice.ts'], {
    encoding: 'utf8',
    timeout: 15000,
  })
  const [heading, ...rows] = output.trim().split(/\r?\n/)
  assert.match(heading, /example inputs/i)
  const expected = [
    ['Desktop', models.max],
    ['Shared memory', models.phi],
    ['Phone', models.plus],
    ['Data saver', models.quick],
  ] as const
  assert.equal(rows.length, expected.length)
  expected.forEach(([label, model], i) => {
    assert.equal(rows[i].replace(/\s+/g, ' '), [label, model.name, model.size].join(' '))
  })
})
