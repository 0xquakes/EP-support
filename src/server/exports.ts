import { chromium, Browser } from 'playwright'
import { prisma } from '@/lib/db'
import { TeacherOnePager, ParentSummary, EPPack, SafetyEscalationSheet, ExportCaseData } from '@/templates'
import { HYPOTHESES, PATHWAYS } from '@/lib/constants'
import { getAllMeasures, FREQUENCY_OPTIONS, computeAllMeasureSummaries, MeasureEntry } from '@/lib/measures'
import { getStrategyById } from '@/lib/strategies'
import { draftOutputs, missingInfoChecklist, isLLMAvailable } from '@/server/llm'
import * as fs from 'fs'
import * as path from 'path'

export type ExportType = 'TEACHER_ONEPAGER' | 'PARENT_SUMMARY' | 'EP_PACK' | 'SAFETY_ESCALATION'

let browserInstance: Browser | null = null

async function getBrowser(): Promise<Browser> {
  if (!browserInstance) {
    browserInstance = await chromium.launch({
      headless: true,
    })
  }
  return browserInstance
}

export async function closeBrowser(): Promise<void> {
  if (browserInstance) {
    await browserInstance.close()
    browserInstance = null
  }
}

/**
 * Assemble all case data needed for exports
 */
export async function assembleCaseData(caseId: string): Promise<ExportCaseData> {
  const caseRecord = await prisma.case.findUnique({
    where: { id: caseId },
    include: {
      school: true,
      safetyTriage: true,
      consultation: true,
      hypotheses: true,
      plan: {
        include: {
          measures: true,
        },
      },
    },
  })

  if (!caseRecord) {
    throw new Error(`Case not found: ${caseId}`)
  }

  // Get measure entries for summary
  const entries = await prisma.measureEntry.findMany({
    where: { caseId },
    orderBy: { occurredAt: 'desc' },
  })

  const formattedEntries: MeasureEntry[] = entries.map(e => ({
    id: e.id,
    measureId: e.measureId,
    valueNumber: e.valueNumber,
    valueText: e.valueText,
    occurredAt: e.occurredAt.toISOString(),
    createdAt: e.createdAt.toISOString(),
  }))

  // Get all measures info
  const allMeasures = getAllMeasures()

  // Compute measure summaries
  const measureIds = caseRecord.plan?.measures.map(m => m.measureId) || []
  const summaries = computeAllMeasureSummaries(measureIds, formattedEntries, 14)
  const fidelitySummary = summaries.find(s => s.measureId === 'MEAS_FIDELITY_TICK')

  // Build actions with strategy details
  const actions = ((caseRecord.plan?.actions as unknown[]) || []).map((a: unknown) => {
    const action = a as {
      strategyId: string
      strategyName: string
      who: string
      when: string
      frequency: string
      dose: string
      script: string
    }
    const strategy = getStrategyById(action.strategyId)
    return {
      ...action,
      howTo: strategy?.howTo || [],
      pitfalls: strategy?.pitfalls || [],
      whyItHelps: strategy?.whyItHelps || '',
      whatToExpect: strategy?.whatToExpect || '',
      howToIntroduce: strategy?.howToIntroduce || '',
    }
  })

  // Build measures with labels
  const measures = (caseRecord.plan?.measures || []).map(m => {
    const measureInfo = allMeasures.find(am => am.id === m.measureId)
    const freqLabel = FREQUENCY_OPTIONS.find(f => f.value === m.frequency)?.label || m.frequency
    return {
      measureId: m.measureId,
      measureName: measureInfo?.name || m.measureId,
      frequency: m.frequency,
      frequencyLabel: freqLabel,
    }
  })

  // Build hypotheses with labels
  const hypotheses = caseRecord.hypotheses.map(h => {
    const hypInfo = HYPOTHESES.find(hyp => hyp.id === h.hypothesisId)
    return {
      hypothesisId: h.hypothesisId,
      hypothesisLabel: hypInfo?.label || h.hypothesisId,
      rationale: h.rationale,
    }
  })

  const pathwayInfo = caseRecord.pathway ? PATHWAYS.find(p => p.id === caseRecord.pathway) : null

  // Build base case data (without LLM content)
  const baseCaseData: ExportCaseData = {
    id: caseRecord.id,
    pupilInitials: caseRecord.pupilInitials,
    yearGroup: caseRecord.yearGroup,
    keyAdults: caseRecord.keyAdults,
    pathway: caseRecord.pathway,
    pathwayLabel: pathwayInfo?.label || caseRecord.pathway || null,
    school: { name: caseRecord.school?.name || 'Unknown School' },
    createdAt: caseRecord.createdAt.toISOString(),
    safetyTriage: caseRecord.safetyTriage ? {
      immediateRisk: caseRecord.safetyTriage.immediateRisk,
      weaponsOrSeriousHarm: caseRecord.safetyTriage.weaponsOrSeriousHarm,
      missingEpisodes: caseRecord.safetyTriage.missingEpisodes,
      safeguardingConcern: caseRecord.safetyTriage.safeguardingConcern,
      notes: caseRecord.safetyTriage.notes,
      outcome: caseRecord.safetyTriage.outcome,
    } : null,
    consultation: caseRecord.consultation ? {
      strengths: caseRecord.consultation.strengths,
      twoWeekGoal: caseRecord.consultation.twoWeekGoal,
      presentingConcern: caseRecord.consultation.presentingConcern,
      contextTriggers: caseRecord.consultation.contextTriggers as string[] | null,
      earlySigns: caseRecord.consultation.earlySigns,
      adultResponses: caseRecord.consultation.adultResponses,
      whatHelps: caseRecord.consultation.whatHelps,
      whenOk: caseRecord.consultation.whenOk,
      whatTriedAlready: caseRecord.consultation.whatTriedAlready,
      pathwaySpecific: caseRecord.consultation.pathwaySpecific as Record<string, unknown> | null,
    } : null,
    hypotheses,
    plan: caseRecord.plan ? {
      reviewDate: caseRecord.plan.reviewDate?.toISOString() || null,
      actions,
      measures,
    } : null,
    measureSummary: {
      summaries: summaries.map(s => ({
        measureId: s.measureId,
        measureName: s.measureName,
        entryCount: s.entryCount,
        direction: s.direction,
        directionLabel: s.directionLabel,
        firstWeekAvg: s.firstWeekAvg,
        secondWeekAvg: s.secondWeekAvg,
        percentChange: s.percentChange,
        fidelityRate: s.fidelityRate,
      })),
      overallFidelity: fidelitySummary?.fidelityRate ?? null,
      totalEntries: entries.length,
    },
    llmText: null,
    missingInfo: null,
  }

  // Generate LLM content if available
  const selectedStrategies = actions.map(a => a.strategyName)

  try {
    if (isLLMAvailable()) {
      const [llmOutputs, missingInfo] = await Promise.all([
        draftOutputs(baseCaseData, selectedStrategies),
        missingInfoChecklist(baseCaseData),
      ])

      baseCaseData.llmText = {
        teacherText: llmOutputs.teacherText,
        parentText: llmOutputs.parentText,
        epText: llmOutputs.epText,
      }
      baseCaseData.missingInfo = missingInfo
    } else {
      // Use deterministic fallback for missing info even without LLM
      baseCaseData.missingInfo = await missingInfoChecklist(baseCaseData)
    }
  } catch (error) {
    console.error('LLM generation failed, using structured fallback:', error)
    // missingInfo will use deterministic fallback
    baseCaseData.missingInfo = await missingInfoChecklist(baseCaseData)
  }

  return baseCaseData
}

/**
 * Render template to HTML string
 */
export function renderTemplate(type: ExportType, data: ExportCaseData): string {
  switch (type) {
    case 'TEACHER_ONEPAGER':
      return TeacherOnePager({ data })
    case 'PARENT_SUMMARY':
      return ParentSummary({ data })
    case 'EP_PACK':
      return EPPack({ data })
    case 'SAFETY_ESCALATION':
      return SafetyEscalationSheet({ data })
    default:
      throw new Error(`Unknown export type: ${type}`)
  }
}

/**
 * Generate PDF from HTML using Playwright
 */
export async function generatePDF(html: string): Promise<Buffer> {
  const browser = await getBrowser()
  const page = await browser.newPage()

  try {
    await page.setContent(html, { waitUntil: 'networkidle' })

    const pdf = await page.pdf({
      format: 'A4',
      printBackground: true,
      margin: {
        top: '0mm',
        right: '0mm',
        bottom: '0mm',
        left: '0mm',
      },
    })

    return pdf
  } finally {
    await page.close()
  }
}

/**
 * Save PDF to disk and return path
 */
export async function savePDF(pdf: Buffer, caseId: string, type: ExportType): Promise<string> {
  const exportDir = path.join(process.cwd(), 'exports')

  // Ensure exports directory exists
  if (!fs.existsSync(exportDir)) {
    fs.mkdirSync(exportDir, { recursive: true })
  }

  const timestamp = Date.now()
  const filename = `${type.toLowerCase()}_${caseId.substring(0, 8)}_${timestamp}.pdf`
  const filepath = path.join(exportDir, filename)

  fs.writeFileSync(filepath, pdf)

  return filepath
}

/**
 * Create export record and generate PDF
 */
export async function createExport(
  caseId: string,
  type: ExportType,
  userId?: string
): Promise<{ id: string; html: string; pdfPath: string }> {
  // Assemble data
  const data = await assembleCaseData(caseId)

  // Render HTML
  const html = renderTemplate(type, data)

  // Generate PDF
  const pdfBuffer = await generatePDF(html)

  // Save PDF
  const pdfPath = await savePDF(pdfBuffer, caseId, type)

  // Create export record
  const exportRecord = await prisma.export.create({
    data: {
      caseId,
      type,
      html,
      pdfPath,
      createdById: userId,
    },
  })

  // Create audit log
  await prisma.auditLog.create({
    data: {
      caseId,
      userId,
      action: 'GENERATE_EXPORT',
      details: { type, exportId: exportRecord.id },
    },
  })

  return {
    id: exportRecord.id,
    html,
    pdfPath,
  }
}

/**
 * Get export by ID
 */
export async function getExport(exportId: string) {
  return prisma.export.findUnique({
    where: { id: exportId },
  })
}

/**
 * List exports for a case
 */
export async function listExports(caseId: string) {
  return prisma.export.findMany({
    where: { caseId },
    orderBy: { createdAt: 'desc' },
  })
}
