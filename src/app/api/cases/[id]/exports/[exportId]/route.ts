import { NextRequest, NextResponse } from 'next/server'
import { getExport } from '@/server/exports'
import * as fs from 'fs'
import * as path from 'path'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; exportId: string }> }
) {
  try {
    const { exportId } = await params

    const exportRecord = await getExport(exportId)

    if (!exportRecord) {
      return NextResponse.json(
        { error: 'Export not found' },
        { status: 404 }
      )
    }

    // Check if PDF file exists
    if (!exportRecord.pdfPath || !fs.existsSync(exportRecord.pdfPath)) {
      return NextResponse.json(
        { error: 'PDF file not found' },
        { status: 404 }
      )
    }

    // Read the PDF file
    const pdfBuffer = fs.readFileSync(exportRecord.pdfPath)
    const filename = path.basename(exportRecord.pdfPath)

    // Return the PDF as a download
    return new NextResponse(pdfBuffer, {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Content-Length': pdfBuffer.length.toString(),
      },
    })
  } catch (error) {
    console.error('Failed to download export:', error)
    return NextResponse.json(
      { error: 'Failed to download export' },
      { status: 500 }
    )
  }
}
