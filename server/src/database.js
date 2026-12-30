import { PrismaClient } from '@prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'
export function connect(url) {
  if (url) return new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) })
}
