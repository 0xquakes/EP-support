import { NextRequest, NextResponse } from 'next/server'
import { getQuestionsForPathway, getAllQuestions } from '@/lib/questions'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ pathway: string }> }
) {
  try {
    const { pathway } = await params

    // Special case: return all questions merged (hypothesis-driven mode)
    if (pathway === 'all' || pathway === 'ALL') {
      const questions = getAllQuestions()
      return NextResponse.json(questions)
    }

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
