import { NextResponse } from 'next/server'
import { checkDBConnection } from '@/lib/db'

export async function GET() {
  const dbStatus = await checkDBConnection()

  if (!dbStatus.connected) {
    return NextResponse.json(
      {
        status: 'unhealthy',
        database: dbStatus,
      },
      { status: 503 }
    )
  }

  return NextResponse.json({
    status: 'healthy',
    database: { connected: true },
  })
}
