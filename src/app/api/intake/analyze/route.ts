import { NextRequest, NextResponse } from 'next/server'
import { computeInference, interpretFreeText, getStrategyRecommendations } from '@/lib/inference'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { symptoms, freeText } = body as {
      symptoms: string[]
      freeText?: string
    }

    if (!symptoms || !Array.isArray(symptoms)) {
      return NextResponse.json(
        { error: 'symptoms must be an array of symptom IDs' },
        { status: 400 }
      )
    }

    // Compute initial inference from symptoms
    let result = computeInference(symptoms)

    // If free text provided and scores need refinement, use LLM
    if (freeText && freeText.trim().length > 20) {
      result = await interpretFreeText(freeText, result)
    }

    // Get strategy recommendations based on top hypotheses
    const recommendedStrategies = await getStrategyRecommendations(result.topHypotheses)

    return NextResponse.json({
      ...result,
      recommendedStrategies,
      symptomCount: symptoms.length
    })
  } catch (error) {
    console.error('Intake analysis error:', error)
    return NextResponse.json(
      { error: 'Failed to analyze intake' },
      { status: 500 }
    )
  }
}

// Also support GET for fetching symptoms list
export async function GET() {
  const { getSymptomsByCategory } = await import('@/lib/inference')

  return NextResponse.json({
    categories: getSymptomsByCategory()
  })
}
