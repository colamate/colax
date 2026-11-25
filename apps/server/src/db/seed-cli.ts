import { closeDatabase, runMigrations } from './migrate.js'
import { seedDatabase } from './seed.js'

try {
  await runMigrations()
  const summary = await seedDatabase()
  console.log(
    `[db] seeded ${summary.roles} roles, ${summary.permissions} permissions; admin ${summary.managerEmail} (${
      summary.managerCreated ? 'created' : 'existing'
    })`,
  )
} finally {
  await closeDatabase()
}
