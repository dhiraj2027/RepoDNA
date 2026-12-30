export const version = 6
const take = 20
export function storage(db) {
  const data = new Map()
  return {
    get: (id) => (db ? db.repository.findUnique({ where: { id } }) : data.get(id)),
    async list(page = 1) {
      const skip = (page - 1) * take
      if (db) {
        const [items, total] = await db.$transaction(
          [
            db.repository.findMany({
              select: {
                id: true,
                url: true,
                branch: true,
                description: true,
                revision: true,
                updatedAt: true,
              },
              orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
              skip,
              take,
            }),
            db.repository.count(),
          ],
          { isolationLevel: 'RepeatableRead' },
        )
        return { items, total }
      }
      const items = [...data.values()]
        .reverse()
        .slice(skip, skip + take)
        .map(({ id, url, revision, description, branch, updatedAt }) => ({
          id,
          url,
          revision,
          description,
          branch,
          updatedAt,
        }))
      return { items, total: data.size }
    },
    async save(row, previous) {
      if (db) {
        // Commit the replacement and eviction together so a failed refresh keeps all old data.
        const compatible =
          previous?.version === row.version &&
          previous.analysis.cachePolicy === row.analysis.cachePolicy
        const revisions = row.analysis.history?.commits.map((c) => c.hash) || []
        const deleteMany =
          compatible && revisions.length
            ? { OR: [{ version: { not: row.version } }, { revision: { notIn: revisions } }] }
            : {}
        await db.repository.upsert({
          where: { id: row.id },
          create: row,
          update: { ...row, snapshots: { deleteMany } },
        })
      } else {
        data.delete(row.id)
        data.set(row.id, { ...row, updatedAt: new Date() })
      }
    },
    async remove(id) {
      if (db) await db.repository.delete({ where: { id } })
      else data.delete(id)
    },
  }
}
