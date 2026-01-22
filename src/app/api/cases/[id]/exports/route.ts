import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { createExport, listExports, ExportType } from '@/server/exports'

const VALID_TYPES: ExportType[] = ['TEACHER_ONEPAGER', 'PARENT_SUMMARY', 'EP_PACK', 'SAFETY_ESCALATION']

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: caseId } = await params
    const exports = await listExports(caseId)
    return NextResponse.json(exports)
  } catch (error) {
    console.error('Failed to list exports:', error)
    return NextResponse.json(
      { error: 'Failed to list exports' },
      { status: 500 }
    )
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth()
    const { id: caseId } = await params
    const body = await request.json()
    const { type } = body

    if (!type || !VALID_TYPES.includes(type)) {
      return NextResponse.json(
        { error: `Invalid export type. Must be one of: ${VALID_TYPES.join(', ')}` },
        { status: 400 }
      )
    }

    const result = await createExport(caseId, type as ExportType, session?.user?.id)

    return NextResponse.json({
      id: result.id,
      pdfPath: result.pdfPath,
      message: 'Export generated successfully',
    }, { status: 201 })
  } catch (error) {
    console.error('Failed to generate export:', error)
    return NextResponse.json(
      { error: 'Failed to generate export' },
      { status: 500 }
    )
  }
}
