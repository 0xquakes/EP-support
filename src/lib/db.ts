import { PrismaClient } from '@prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'
import { Pool } from 'pg'

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

function createPrismaClient() {
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
  })
  const adapter = new PrismaPg(pool)
  return new PrismaClient({ adapter })
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient()

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma

/**
 * Database connection status
 */
export interface DBStatus {
  connected: boolean
  error?: string
  hint?: string
}

/**
 * Check if the database is connected and migrations are applied
 */
export async function checkDBConnection(): Promise<DBStatus> {
  try {
    // Try a simple query
    await prisma.$queryRaw`SELECT 1`

    // Check if core tables exist (ContentMeta is seeded first)
    const tables = await prisma.$queryRaw<Array<{ tablename: string }>>`
      SELECT tablename FROM pg_tables WHERE schemaname = 'public'
    `

    const tableNames = tables.map((t) => t.tablename)
    const requiredTables = ['User', 'School', 'Case', 'ContentMeta']
    const missingTables = requiredTables.filter((t) => !tableNames.includes(t))

    if (missingTables.length > 0) {
      return {
        connected: false,
        error: 'Database migrations not applied',
        hint: 'Run: npm run db:migrate && npm run db:seed',
      }
    }

    // Check if seed data exists
    const contentCount = await prisma.contentMeta.count()
    if (contentCount === 0) {
      return {
        connected: false,
        error: 'Database not seeded',
        hint: 'Run: npm run db:seed',
      }
    }

    return { connected: true }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)

    // Connection refused = Docker not running
    if (message.includes('ECONNREFUSED') || message.includes('connect ECONNREFUSED')) {
      return {
        connected: false,
        error: 'Cannot connect to database',
        hint: 'Make sure Docker is running, then run: npm run db:up',
      }
    }

    // Database doesn't exist
    if (message.includes('does not exist') || message.includes('ENOTFOUND')) {
      return {
        connected: false,
        error: 'Database not found',
        hint: 'Run: npm run db:up && npm run db:migrate',
      }
    }

    // Authentication error
    if (message.includes('authentication') || message.includes('password')) {
      return {
        connected: false,
        error: 'Database authentication failed',
        hint: 'Check DATABASE_URL in .env file matches docker-compose.yml',
      }
    }

    return {
      connected: false,
      error: message,
      hint: 'Run: npm run dev:setup',
    }
  }
}

/**
 * Format a database error into a user-friendly message
 */
export function formatDBError(error: unknown): DBStatus {
  const message = error instanceof Error ? error.message : String(error)

  // Connection errors
  if (message.includes('ECONNREFUSED')) {
    return {
      connected: false,
      error: 'Database connection lost',
      hint: 'Check Docker is running: npm run db:up',
    }
  }

  // Table doesn't exist = migrations not run
  if (message.includes('does not exist') || message.includes('relation')) {
    return {
      connected: false,
      error: 'Database schema missing',
      hint: 'Run: npm run db:migrate',
    }
  }

  // Generic error
  return {
    connected: false,
    error: `Database error: ${message.substring(0, 100)}`,
    hint: 'Check console for details',
  }
}
