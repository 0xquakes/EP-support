import { NextRequest, NextResponse } from 'next/server'
import { getQuestionsForPathway } from '@/lib/questions'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ pathway: string }> }
) {
  try {
    const { pathway } = await params
    const questions = getQuestionsForPathway(pathway)
    return NextResponse.json(questions)
  } catch (error) {
    console.error('Failed to get questions:', error)
    return NextResponse.json(
      { error: 'Failed to get questions' },
      { status: 500 }
    )
  }
}
