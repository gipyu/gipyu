import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import { dirname, resolve, sep } from 'node:path'
import test from 'node:test'

const scripts = JSON.parse(readFileSync('package.json', 'utf8')).scripts

function anchors(file: string) {
  const headings = readFileSync(file, 'utf8').matchAll(/^#{1,6} +(.+)$/gm)
  return Array.from(headings, ([, title]) =>
    title
      .trim()
      .toLowerCase()
      .replace(/[^\p{L}\p{N}_ -]/gu, '')
      .replaceAll(' ', '-'),
  )
}

for (const page of ['README.md', 'docs/quickstart.id.md']) {
  const source = readFileSync(page, 'utf8')

  test(page + ' links to local files and headings that exist', () => {
    const prose = source.replace(/^```.*?^```/gms, '')
    const links = Array.from(prose.matchAll(/\]\(([^)\s]+)\)|\b(?:href|src|srcset)="([^"]+)"/g))
    assert.ok(links.length > 0)
    for (const [, markdown, html] of links) {
      const link = markdown ?? html
      if (/^(?:https?:|mailto:|\/\/)/i.test(link)) continue
      const [path, anchor] = link.split('#')
      const file = path ? resolve(dirname(page), path) : resolve(page)
      assert.ok(file.startsWith(process.cwd() + sep), link)
      assert.ok(statSync(file, { throwIfNoEntry: false })?.isFile(), link)
      if (anchor) assert.ok(anchors(file).includes(anchor), link)
    }
  })

  test(page + ' uses npm scripts shipped in the kit', () => {
    const commands = Array.from(source.matchAll(/^npm (?:run +(\S+)|(test))(?=\s|$)/gm))
    assert.ok(commands.length > 0)
    for (const [command, name, shortcut] of commands) {
      assert.ok(Object.hasOwn(scripts, name ?? shortcut), command)
    }
  })
}
