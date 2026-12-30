export const version = 5
export function storage(db) {
  const data = new Map()
  return {
    get: (id) => (db ? db.repository.findUnique({ where: { id } }) : data.get(id)),
    list: async () =>
      db
        ? db.repository.findMany({
            select: {
              id: true,
              url: true,
              branch: true,
              description: true,
              revision: true,
              updatedAt: true,
            },
            orderBy: { updatedAt: 'desc' },
          })
        : [...data.values()].reverse().map(({ id, url, revision, description, branch }) => ({
            id,
            url,
            revision,
            description,
            branch,
          })),
    async save(row) {
      if (db) await db.repository.upsert({ where: { id: row.id }, create: row, update: row })
      else {
        data.delete(row.id)
        data.set(row.id, row)
      }
    },
    async remove(id) {
      if (db) await db.repository.delete({ where: { id } })
      else data.delete(id)
    },
  }
}
