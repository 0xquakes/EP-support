import { NextRequest, NextResponse } from 'next/server'
import { assembleCaseData, renderTemplate, ExportType } from '@/server/exports'

const VALID_TYPES: ExportType[] = ['TEACHER_ONEPAGER', 'PARENT_SUMMARY', 'EP_PACK', 'SAFETY_ESCALATION']

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: caseId } = await params
    const { searchParams } = new URL(request.url)
    const type = searchParams.get('type') as ExportType

    if (!type || !VALID_TYPES.includes(type)) {
      return NextResponse.json(
        { error: `Invalid export type. Must be one of: ${VALID_TYPES.join(', ')}` },
        { status: 400 }
      )
    }

    const data = await assembleCaseData(caseId)
    const html = renderTemplate(type, data)

    // Return HTML for preview
    return new NextResponse(html, {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
      },
    })
  } catch (error) {
    console.error('Failed to preview export:', error)
    return NextResponse.json(
      { error: 'Failed to preview export' },
      { status: 500 }
    )
  }
}
