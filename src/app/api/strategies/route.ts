import { NextResponse } from 'next/server'
import { getAllStrategies } from '@/lib/strategies'

export async function GET() {
  try {
    const strategies = getAllStrategies()
    return NextResponse.json(strategies)
  } catch (error) {
    console.error('Failed to get strategies:', error)
    return NextResponse.json(
      { error: 'Failed to get strategies' },
      { status: 500 }
    )
  }
}
