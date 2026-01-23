import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { interpretDocument } from '@/lib/documentInterpreter'
import { createAuditLog } from '@/lib/audit'

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth()
    const { id: caseId } = await params
    const body = await request.json()
    const { text } = body

    if (!text || typeof text !== 'string') {
      return NextResponse.json(
        { error: 'Text is required' },
        { status: 400 }
      )
    }

    if (text.trim().length < 50) {
      return NextResponse.json(
        { error: 'Please paste more text (at least 50 characters)' },
        { status: 400 }
      )
    }

    // Interpret the document
    const result = await interpretDocument(text)

    // Log the interpretation attempt
    await createAuditLog({
      caseId,
      userId: session?.user?.id,
      action: 'INTERPRET_DOCUMENT',
      details: {
        textLength: text.length,
        confidence: result.confidence,
        topHypothesesCount: result.topHypotheses.length,
        extractedFields: Object.entries(result.extraction)
          .filter(([, v]) => v !== null)
          .map(([k]) => k),
      },
    })

    return NextResponse.json(result)
  } catch (error) {
    console.error('Failed to interpret document:', error)
    return NextResponse.json(
      { error: 'Failed to interpret document' },
      { status: 500 }
    )
  }
}
