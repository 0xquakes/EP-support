import { NextResponse } from 'next/server'
import { getAllMeasures } from '@/lib/measures'

export async function GET() {
  try {
    const measures = getAllMeasures()
    return NextResponse.json(measures)
  } catch (error) {
    console.error('Failed to get measures:', error)
    return NextResponse.json(
      { error: 'Failed to get measures' },
      { status: 500 }
    )
  }
}
