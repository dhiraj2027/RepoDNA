import { expect, it, vi } from 'vitest'
import { storage } from '../../src/repository/store.js'
it('keeps reanalyzed rows first and pages summaries without exposing analysis', async () => {
  const store = storage()
  for (let id = 1; id <= 22; id++) await store.save({ id, analysis: { files: [] } })
  await store.save({ id: 1, analysis: { files: [] } })
  const first = await store.list(1)
  expect(first.total).toBe(22)
  expect(first.items).toHaveLength(20)
  expect(first.items[0].id).toBe(1)
  expect(first.items[0]).not.toHaveProperty('analysis')
  expect((await store.list(2)).items.map((r) => r.id)).toEqual([3, 2])
  expect((await store.list(3)).items).toEqual([])
})
it('bounds the database query and sorts equal timestamps deterministically', async () => {
  const findMany = vi.fn(async () => [{ id: 'last' }])
  const db = {
    repository: { findMany, count: async () => 41 },
    $transaction: (ops) => Promise.all(ops),
  }
  expect(await storage(db).list(3)).toEqual({ items: [{ id: 'last' }], total: 41 })
  expect(findMany).toHaveBeenCalledWith(
    expect.objectContaining({
      take: 20,
      skip: 40,
      orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
    }),
  )
})
