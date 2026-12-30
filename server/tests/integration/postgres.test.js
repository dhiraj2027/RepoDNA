import { it, expect } from 'vitest'
import { randomUUID } from 'node:crypto'
import { connect } from '../../src/database.js'
import { storage } from '../../src/repository/store.js'
const url = process.env.TEST_DATABASE_URL
it.skipIf(!url)(
  'round-trips JSON, enforces uniqueness and cascades in an isolated local database',
  async () => {
    const parsed = new URL(url)
    if (!['localhost', '127.0.0.1'].includes(parsed.hostname) || !parsed.pathname.endsWith('_test'))
      throw new Error('Use a disposable local database ending in _test')
    const db = connect(url)
    const store = storage(db)
    const id = randomUUID()
    const row = {
      id,
      revision: 'abc',
      version: 1,
      branch: 'main',
      description: 'Fixture',
      url: 'test-' + id,
      analysis: { files: [{ path: 'a.js' }] },
    }
    try {
      await store.save(row)
      await store.save(row)
      expect((await store.list(1)).items[0].id).toBe(id)
      expect((await store.get(id)).analysis).toEqual(row.analysis)
      await expect(
        db.repository.create({ data: { ...row, id: randomUUID() } }),
      ).rejects.toMatchObject({ code: 'P2002' })
      const data = { repositoryId: id, revision: '123', version: 1, data: {} }
      await db.snapshot.create({ data })
      await expect(db.snapshot.create({ data })).rejects.toMatchObject({ code: 'P2002' })
      const history = { commits: [{ hash: data.revision }] }
      const updated = { ...row, analysis: { ...row.analysis, history } }
      await store.save(updated, row)
      expect(await db.snapshot.count({ where: { repositoryId: id } })).toBe(1)
      const changed = { ...updated, analysis: { ...updated.analysis, cachePolicy: 'changed' } }
      await store.save(changed, updated)
      expect(await db.snapshot.count({ where: { repositoryId: id } })).toBe(0)
      await db.snapshot.create({ data })
      await store.save(
        {
          ...changed,
          analysis: { ...changed.analysis, history: { commits: [{ hash: 'other' }] } },
        },
        changed,
      )
      expect(await db.snapshot.count({ where: { repositoryId: id } })).toBe(0)
      await db.snapshot.create({ data })
      await store.remove(id)
      expect(await db.snapshot.count({ where: { repositoryId: id } })).toBe(0)
      await expect(db.snapshot.create({ data })).rejects.toMatchObject({ code: 'P2003' })
    } finally {
      await db.repository.deleteMany({ where: { id } })
      await db.$disconnect()
    }
  },
  20000,
)
