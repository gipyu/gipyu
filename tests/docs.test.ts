import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import test from 'node:test'
import { models } from '../web/src/lab/recommend'

const scripts = JSON.parse(readFileSync('package.json', 'utf8')).scripts
const pages = ['.', 'docs'].flatMap((dir) =>
  readdirSync(dir)
    .filter((name) => name.endsWith('.md'))
    .map((name) => join(dir, name)),
)
pages.push('model-lab/README.md')

function prose(source: string) {
  return source.replace(/^ {0,3}```.*?^ {0,3}```/gms, '')
}

function anchors(file: string) {
  const headings = prose(readFileSync(file, 'utf8')).matchAll(/^#{1,6} +(.+)$/gm)
  return Array.from(headings, ([, title]) =>
    title
      .trim()
      .toLowerCase()
      .replace(/[^\p{L}\p{N}_ -]/gu, '')
      .replaceAll(' ', '-'),
  )
}

function localLinks(source: string) {
  const links = prose(source).matchAll(/\]\(([^)\s]+)\)|\b(?:href|src|srcset)=["']([^"']+)["']/gi)
  return Array.from(links, ([, markdown, html]) => markdown ?? html).filter(
    (link) => !/^(?:https?:|mailto:|\/\/)/i.test(link),
  )
}

// Catch accidental active content and external resources in local badges.
function checkSvg(file: string) {
  const svg = readFileSync(file, 'utf8')
  assert.match(svg, /<svg\b/i, file)
  assert.doesNotMatch(
    svg,
    /<!DOCTYPE|<\?xml-stylesheet|<(?:script|foreignObject|iframe|animate\w*|set)\b|\bon\w+\s*=/i,
    file,
  )
  assert.doesNotMatch(svg, /@import|\b(?:href|src)\s*=(?!\s*["']#)|\burl\((?!\s*["']?#)/i, file)
}

test('Guides link to existing local files, illustrations and headings', () => {
  for (const page of pages) {
    for (const link of localLinks(readFileSync(page, 'utf8'))) {
      const [path, anchor] = link.split('#')
      const file = path ? resolve(dirname(page), path.split('?')[0]) : resolve(page)
      const message = page + ' → ' + link
      assert.ok(file.startsWith(process.cwd() + sep), message)
      assert.ok(statSync(file, { throwIfNoEntry: false })?.isFile(), message)
      if (anchor && file.endsWith('.md'))
        assert.ok(anchors(file).includes(decodeURIComponent(anchor)), message)
      if (file.endsWith('.svg')) checkSvg(file)
    }
  }
})

test('Guide commands use npm scripts shipped in the kit', () => {
  for (const page of pages) {
    const source = readFileSync(page, 'utf8')
    for (const [command, name, shortcut] of source.matchAll(
      /\bnpm +(?:run +(?:--silent +)?([\w:.-]+)|(test))\b/g,
    )) {
      assert.ok(Object.hasOwn(scripts, name ?? shortcut), page + ' → ' + command)
    }
  }
})

test('README links every translation, model guide, support, code of conduct and MIT license', () => {
  const links = localLinks(readFileSync('README.md', 'utf8')).map((link) => resolve(link.split('#')[0]))
  const translations = pages.filter((page) => /quickstart\..+\.md$/.test(page))
  assert.ok(translations.length >= 7)
  for (const page of [
    ...translations,
    'docs/models.md',
    'SUPPORT.md',
    'CODE_OF_CONDUCT.md',
    'LICENSE',
  ]) {
    assert.ok(links.includes(resolve(page)), 'Missing README link to ' + page)
  }
  assert.match(readFileSync('LICENSE', 'utf8'), /^MIT License\b/)
})

test('Model guide lists the browser labels and download sizes shown by Model Lab', () => {
  const rows = readFileSync('docs/models.md', 'utf8')
    .split('\n')
    .map((row) => row.split('|').map((cell) => cell.trim()))
  for (const { name, size } of Object.values(models)) {
    assert.equal(rows.find((row) => row[1] === name)?.[2], size, name)
  }
})

test('Version and license badges agree with the distribution', () => {
  const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
  const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'))
  const badge = (name: string) => readFileSync('docs/brand/' + name + '.svg', 'utf8')
  assert.equal(lock.version, pkg.version)
  assert.equal(lock.packages[''].version, pkg.version)
  assert.equal(lock.packages[''].license, pkg.license)
  assert.equal(pkg.license, 'MIT')
  assert.ok(badge('license').includes('>' + pkg.license + '</text>'))
  assert.ok(badge('release').includes('>v' + pkg.version + '</text>'))
  assert.ok(badge('models').includes('>' + Object.keys(models).length + ' models</text>'))
})
