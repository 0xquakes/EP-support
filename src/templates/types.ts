// Types for export templates

export interface LLMGeneratedText {
  teacherText: string | null
  parentText: string | null
  epText: string | null
}

export interface MissingInfoItem {
  field: string
  label: string
  importance: 'required' | 'recommended' | 'optional'
}

export interface ExportCaseData {
  id: string
  pupilInitials: string
  yearGroup: string
  keyAdults: string | null
  pathway: string | null // Optional - system is now hypothesis-driven
  pathwayLabel: string | null
  school: { name: string }
  createdAt: string
  safetyTriage: {
    immediateRisk: boolean
    weaponsOrSeriousHarm: boolean
    missingEpisodes: boolean
    safeguardingConcern: boolean
    notes: string | null
    outcome: string
  } | null
  consultation: {
    strengths: string | null
    twoWeekGoal: string | null
    presentingConcern: string | null
    contextTriggers: string[] | null
    earlySigns: string | null
    adultResponses: string | null
    whatHelps: string | null
    whenOk: string | null
    whatTriedAlready: string | null
    pathwaySpecific: Record<string, unknown> | null
  } | null
  hypotheses: Array<{
    hypothesisId: string
    hypothesisLabel: string
    rationale: string
  }>
  plan: {
    reviewDate: string | null
    actions: Array<{
      strategyId: string
      strategyName: string
      who: string
      when: string
      frequency: string
      dose: string
      script: string
      howTo: string[]
      pitfalls: string[]
      whyItHelps: string
      whatToExpect: string
      howToIntroduce: string
    }>
    measures: Array<{
      measureId: string
      measureName: string
      frequency: string
      frequencyLabel: string
    }>
  } | null
  measureSummary: {
    summaries: Array<{
      measureId: string
      measureName: string
      entryCount: number
      direction: string
      directionLabel: string
      firstWeekAvg: number | null
      secondWeekAvg: number | null
      percentChange: number | null
      fidelityRate: number | null
    }>
    overallFidelity: number | null
    totalEntries: number
  } | null
  // LLM-generated content (null if unavailable)
  llmText: LLMGeneratedText | null
  missingInfo: MissingInfoItem[] | null
}

export const BASE_STYLES = `
  * {
    margin: 0;
    padding: 0;
    box-sizing: border-box;
  }
  body {
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
    font-size: 11pt;
    line-height: 1.5;
    color: #1f2937;
    background: white;
  }
  .page {
    padding: 20mm;
    max-width: 210mm;
    margin: 0 auto;
  }
  h1 { font-size: 18pt; font-weight: 700; margin-bottom: 8pt; }
  h2 { font-size: 14pt; font-weight: 600; margin-bottom: 6pt; margin-top: 16pt; }
  h3 { font-size: 12pt; font-weight: 600; margin-bottom: 4pt; margin-top: 12pt; }
  p { margin-bottom: 8pt; }
  ul, ol { margin-left: 20pt; margin-bottom: 8pt; }
  li { margin-bottom: 4pt; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 12pt; }
  th, td { padding: 6pt 8pt; text-align: left; border-bottom: 1px solid #e5e7eb; }
  th { background: #f9fafb; font-weight: 600; }
  .header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 16pt; padding-bottom: 12pt; border-bottom: 2px solid #4f46e5; }
  .header-title { font-size: 18pt; font-weight: 700; color: #4f46e5; }
  .header-meta { text-align: right; font-size: 10pt; color: #6b7280; }
  .section { margin-bottom: 16pt; }
  .card { background: #f9fafb; border-radius: 6pt; padding: 12pt; margin-bottom: 12pt; }
  .alert { background: #fef3c7; border-left: 4pt solid #f59e0b; padding: 10pt; margin-bottom: 12pt; }
  .alert-danger { background: #fee2e2; border-left-color: #ef4444; }
  .badge { display: inline-block; padding: 2pt 8pt; border-radius: 10pt; font-size: 9pt; font-weight: 500; }
  .badge-green { background: #d1fae5; color: #065f46; }
  .badge-yellow { background: #fef3c7; color: #92400e; }
  .badge-red { background: #fee2e2; color: #991b1b; }
  .badge-gray { background: #f3f4f6; color: #374151; }
  .footer { margin-top: 24pt; padding-top: 12pt; border-top: 1px solid #e5e7eb; font-size: 9pt; color: #9ca3af; }
  .script-box { background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 4pt; padding: 8pt; font-style: italic; margin: 8pt 0; }
  .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 16pt; }
  @media print {
    .page { padding: 15mm; }
    .no-print { display: none; }
  }
`
