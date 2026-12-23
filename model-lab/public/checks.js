// Each row pairs a prompt with a single deterministic assertion.
export const sampleCases = [
  { prompt: 'Which HTTP status code means Not Found? Give only the number.', contains: '404' },
  {
    prompt:
      'Extract the city and quantity from "Ship 3 boxes to Oslo". Reply only with JSON using the keys city (string) and quantity (number).',
    json: { city: 'Oslo', quantity: 3 },
  },
  {
    prompt: 'Classify "I was charged twice" as billing or shipping. Reply with one lowercase label.',
    exact: 'billing',
  },
]
  .map((row) => JSON.stringify(row))
  .join('\n')

function record(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function validJson(value, depth = 0) {
  if (typeof value === 'number') return Number.isFinite(value)
  if (value === null || typeof value !== 'object') return true
  return depth < 16 && Object.values(value).every((item) => validJson(item, depth + 1))
}

export function parseCases(text) {
  if (typeof text !== 'string' || text.length > 64000)
    throw Error('Use up to 64,000 characters of JSON Lines.')
  const cases = []
  for (const [i, line] of text.split(/\r\n?|\n/).entries()) {
    if (!line.trim()) continue
    const fail = (message) => {
      throw Error('Line ' + (i + 1) + ' · ' + message)
    }
    if (cases.length === 12) fail('Run up to 12 checks at a time.')
    if (line.length > 8000) fail('Use up to 8,000 characters per line.')
    let row
    try {
      row = JSON.parse(line)
    } catch {
      fail('Enter one valid JSON object on this line.')
    }
    if (!record(row) || typeof row.prompt !== 'string' || !row.prompt.trim() || row.prompt.length > 4000)
      fail('Enter a nonempty prompt of up to 4,000 characters.')
    const [rule, ...extra] = Object.keys(row).filter((key) => key !== 'prompt')
    if (extra.length || !['exact', 'contains', 'json'].includes(rule))
      fail('Include a prompt and exactly one of exact, contains or json.')
    if (rule === 'json') {
      if (!record(row.json) || !validJson(row.json))
        fail('Use a JSON object with finite numbers and up to 16 levels of nesting.')
    } else if (typeof row[rule] !== 'string' || !row[rule].trim() || row[rule].length > 2048)
      fail('Use a nonempty string of up to 2,048 characters for ' + rule + '.')
    cases.push(row)
  }
  if (!cases.length) throw Error('Add at least one check, one JSON object per line.')
  return cases
}

// Only walk keys of the bounded expectation. Object keys can arrive in any
// order, while arrays require the same entries at the same positions.
function matches(want, actual) {
  if (want === actual) return true
  if (Array.isArray(want))
    return (
      Array.isArray(actual) &&
      actual.length === want.length &&
      want.every((v, i) => matches(v, actual[i]))
    )
  if (!record(want) || !record(actual)) return false
  const keys = Object.keys(want)
  return (
    keys.length === Object.keys(actual).length &&
    keys.every((k) => Object.hasOwn(actual, k) && matches(want[k], actual[k]))
  )
}

export function judge(test, answer) {
  if (typeof answer !== 'string') return false
  if ('exact' in test) return answer.trim() === test.exact.trim()
  if ('contains' in test) return answer.includes(test.contains)
  try {
    return matches(test.json, JSON.parse(answer))
  } catch {
    return false
  }
}

export function expected(test) {
  if ('exact' in test) return 'Exact ' + JSON.stringify(test.exact.trim())
  if ('contains' in test) return 'Contains ' + JSON.stringify(test.contains)
  return 'JSON ' + JSON.stringify(test.json)
}
