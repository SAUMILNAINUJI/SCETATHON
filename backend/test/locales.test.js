import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const localesDir = path.resolve(currentDir, '../../frontend/src/locales')

function collectKeys(obj, prefix = '') {
  const keys = []
  for (const [key, value] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${key}` : key
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      keys.push(...collectKeys(value, fullKey))
    } else {
      keys.push(fullKey)
    }
  }
  return keys.sort()
}

test('en, gu, and hi locale files contain the exact same translation keys', async () => {
  const [enRaw, guRaw, hiRaw] = await Promise.all([
    readFile(path.join(localesDir, 'en.json'), 'utf8'),
    readFile(path.join(localesDir, 'gu.json'), 'utf8'),
    readFile(path.join(localesDir, 'hi.json'), 'utf8'),
  ])

  const enKeys = collectKeys(JSON.parse(enRaw))
  const guKeys = collectKeys(JSON.parse(guRaw))
  const hiKeys = collectKeys(JSON.parse(hiRaw))

  const missingInGu = enKeys.filter((key) => !guKeys.includes(key))
  const missingInHi = enKeys.filter((key) => !hiKeys.includes(key))
  const missingInEnFromGu = guKeys.filter((key) => !enKeys.includes(key))
  const missingInEnFromHi = hiKeys.filter((key) => !enKeys.includes(key))

  assert.deepEqual(missingInGu, [], `Missing keys in gu.json: ${missingInGu.join(', ')}`)
  assert.deepEqual(missingInHi, [], `Missing keys in hi.json: ${missingInHi.join(', ')}`)
  assert.deepEqual(missingInEnFromGu, [], `Extra keys in gu.json missing from en.json: ${missingInEnFromGu.join(', ')}`)
  assert.deepEqual(missingInEnFromHi, [], `Extra keys in hi.json missing from en.json: ${missingInEnFromHi.join(', ')}`)
})
