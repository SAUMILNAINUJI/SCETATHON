import assert from 'node:assert/strict'
import { test } from 'node:test'
import { calculateCleaningPriority } from '../src/services/cleaningPriority.js'

test('cleaning priority applies the 40/35/25 weights to normalized inputs', () => {
  const now = new Date('2026-12-26T12:00:00.000Z')
  const priority = calculateCleaningPriority({
    usageScore: 100,
    complaintCount: 3,
    scheduledAt: new Date('2026-12-24T12:00:00.000Z'),
    now,
  })

  assert.deepEqual(priority, {
    priorityScore: 100,
    priorityFactors: { usage: 40, complaints: 35, delay: 25 },
  })
})

test('cleaning priority clamps usage, complaints, and delay to their normalized ranges', () => {
  const priority = calculateCleaningPriority({
    usageScore: 150,
    complaintCount: 20,
    scheduledAt: new Date('2026-12-22T12:00:00.000Z'),
    now: new Date('2026-12-26T12:00:00.000Z'),
  })

  assert.equal(priority.priorityScore, 100)
  assert.deepEqual(priority.priorityFactors, { usage: 40, complaints: 35, delay: 25 })
})

test('future cleaning tasks receive no delay points', () => {
  const now = new Date('2026-12-26T12:00:00.000Z')
  const priority = calculateCleaningPriority({
    usageScore: 0,
    complaintCount: 0,
    scheduledAt: new Date('2026-12-27T12:00:00.000Z'),
    now,
  })

  assert.equal(priority.priorityScore, 0)
  assert.equal(priority.priorityFactors.delay, 0)
})
