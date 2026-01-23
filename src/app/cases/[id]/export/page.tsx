'use client'

import { useState, useEffect, useCallback } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { Button, Card, CardHeader, CardContent, Badge } from '@/components/ui'
import { Sparkline, TrendBadge } from '@/components/Sparkline'
import { PrintableResources } from '@/components/PrintableResources'
import { HYPOTHESES, PATHWAYS } from '@/lib/constants'

type ExportType = 'TEACHER_ONEPAGER' | 'PARENT_SUMMARY' | 'EP_PACK' | 'SAFETY_ESCALATION'

interface PlanAction {
  strategyId: string
  strategyName: string
  who: string
  when: string
  frequency: string
  dose: string
  script: string
  linkedMeasureIds: string[]
}

interface MeasureSummary {
  measureId: string
  measureName: string
  measureType: 'NUMBER' | 'BOOLEAN'
  entryCount: number
  direction: 'improving' | 'flat' | 'worsening' | 'insufficient_data'
  directionLabel: string
  firstWeekAvg: number | null
  secondWeekAvg: number | null
  percentChange: number | null
  fidelityRate: number | null
  dataPoints: { date: string; value: number }[]
}

interface SummaryData {
  summaries: MeasureSummary[]
  overallFidelity: number | null
  totalEntries: number
}

interface CaseData {
  id: string
  pupilInitials: string
  yearGroup: string
  keyAdults: string | null
  pathway?: string | null // Optional - system is now hypothesis-driven
  school: { name: string }
  safetyTriage: {
    immediateRisk: boolean
    weaponsOrSeriousHarm: boolean
    missingEpisodes: boolean
    safeguardingConcern: boolean
    notes: string
    outcome: string
  } | null
  consultation: {
    pathwaySpecific: Record<string, unknown>
  } | null
  hypotheses: Array<{
    hypothesisId: string
    rationale: string
  }>
  plan: {
    actions: PlanAction[]
    measures: Array<{
      measureId: string
      frequency: string
    }>
  } | null
}

interface Strategy {
  id: string
  name: string
  howTo: string[]
  scriptTemplates: string[]
  whyItHelps?: string
  whatToExpect?: string
  howToIntroduce?: string
}

interface ExportRecord {
  id: string
  type: ExportType
  createdAt: string
  pdfPath: string
}

const EXPORT_TYPE_MAP: Record<string, ExportType> = {
  'escalation': 'SAFETY_ESCALATION',
  'teacher': 'TEACHER_ONEPAGER',
  'parent': 'PARENT_SUMMARY',
  'ep': 'EP_PACK',
}

const EXPORT_TYPE_LABELS: Record<ExportType, string> = {
  'SAFETY_ESCALATION': 'Safety Escalation',
  'TEACHER_ONEPAGER': 'Teacher 1-Pager',
  'PARENT_SUMMARY': 'Parent Summary',
  'EP_PACK': 'EP Evidence Pack',
}

export default function ExportPage() {
  const params = useParams()
  const router = useRouter()
  const caseId = params.id as string

  const [loading, setLoading] = useState(true)
  const [caseData, setCaseData] = useState<CaseData | null>(null)
  const [strategies, setStrategies] = useState<Strategy[]>([])
  const [summaryData, setSummaryData] = useState<SummaryData | null>(null)
  const [activeTab, setActiveTab] = useState<'escalation' | 'teacher' | 'parent' | 'ep' | 'resources'>('teacher')
  const [exports, setExports] = useState<ExportRecord[]>([])
  const [generating, setGenerating] = useState(false)

  const fetchExports = useCallback(async () => {
    try {
      const res = await fetch(`/api/cases/${caseId}/exports`)
      if (res.ok) {
        const data = await res.json()
        setExports(data)
      }
    } catch (error) {
      console.error('Failed to fetch exports:', error)
    }
  }, [caseId])

  useEffect(() => {
    Promise.all([
      fetch(`/api/cases/${caseId}`).then(res => res.json()),
      fetch(`/api/cases/${caseId}/strategies`).then(res => res.json()),
      fetch(`/api/cases/${caseId}/summary`).then(res => res.json()),
      fetch(`/api/cases/${caseId}/exports`).then(res => res.json())
    ])
      .then(([data, strats, summary, exportsData]) => {
        setCaseData(data)
        setStrategies(strats)
        setSummaryData(summary)
        setExports(exportsData || [])
        // If escalated, default to escalation tab
        if (data.safetyTriage?.outcome === 'STOP_ESCALATE') {
          setActiveTab('escalation')
        }
      })
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [caseId])

  const handleGeneratePDF = async () => {
    const exportType = EXPORT_TYPE_MAP[activeTab]
    if (!exportType) return

    setGenerating(true)
    try {
      const res = await fetch(`/api/cases/${caseId}/exports`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: exportType }),
      })

      if (!res.ok) {
        throw new Error('Failed to generate export')
      }

      const result = await res.json()
      await fetchExports()

      // Download the generated PDF
      window.open(`/api/cases/${caseId}/exports/${result.id}`, '_blank')
    } catch (error) {
      console.error('Failed to generate PDF:', error)
      alert('Failed to generate PDF. Please try again.')
    } finally {
      setGenerating(false)
    }
  }

  const handlePreview = () => {
    const exportType = EXPORT_TYPE_MAP[activeTab]
    if (!exportType) return
    window.open(`/api/cases/${caseId}/exports/preview?type=${exportType}`, '_blank')
  }

  const handleDownload = (exportId: string) => {
    window.open(`/api/cases/${caseId}/exports/${exportId}`, '_blank')
  }

  const getPathwayLabel = (id: string | null | undefined) => {
    if (!id) return null
    return PATHWAYS.find(p => p.id === id)?.label || id
  }
  const getHypothesisLabel = (id: string) => HYPOTHESES.find(h => h.id === id)?.label || id

  // Need summaries for hypotheses (matching TeacherOnePager template)
  const HYPOTHESIS_NEED_SUMMARIES: Record<string, string> = {
    DEMAND_EXCEEDS_SKILL: "The pupil may find certain tasks beyond their current skill level, leading to frustration or avoidance. This isn't about effort - it's about matching the task to what they can currently do.",
    THREAT_AVOIDANCE: "The pupil may be experiencing anxiety or a sense of threat. This can show as withdrawal, fight/flight behaviours, or shutting down. Creating safety is the priority.",
    SENSORY_OVERLOAD: "The pupil experiences the sensory environment differently - sounds, lights, or crowds may be genuinely overwhelming. Adjusting the environment can make a significant difference.",
    SOCIAL_MISMATCH: "The pupil may find social situations confusing. They may struggle to read social cues or understand unwritten rules. Clear, explicit support helps.",
    EXEC_FUNCTION_INITIATION: "The pupil may struggle with organisation, getting started, or managing time. This isn't about willingness - it's about the brain's executive functions.",
    INSTRUCTIONAL_MISMATCH: "The way information is presented may not match how this pupil learns best. They may need different approaches to access the learning.",
    STRESS_CONTEXT: "External factors may be affecting the pupil's capacity to cope with school demands. Their current difficulties may be a response to these pressures."
  }

  const getSelectedStrategies = () => {
    if (!caseData?.plan?.actions) return []
    const actionIds = caseData.plan.actions.map(a => a.strategyId)
    return strategies.filter(s => actionIds.includes(s.id))
  }

  if (loading) {
    return <div className="text-center py-12 text-gray-500">Loading export...</div>
  }

  if (!caseData) {
    return <div className="text-center py-12">Case data not found</div>
  }

  const selectedStrategies = getSelectedStrategies()
  const isEscalated = caseData.safetyTriage?.outcome === 'STOP_ESCALATE'

  const currentExportType = EXPORT_TYPE_MAP[activeTab]
  const recentExportsForTab = exports
    .filter(e => e.type === currentExportType)
    .slice(0, 5)

  return (
    <div className="space-y-6">
      <div className="mb-6 flex flex-col sm:flex-row justify-between items-start gap-4">
        <div>
          <h2 className="text-xl font-semibold text-gray-900">Export Documents</h2>
          <p className="text-gray-600 mt-1">
            {isEscalated
              ? 'Generate escalation documentation for this case.'
              : 'Preview and generate PDF documents.'
            }
          </p>
        </div>
        {activeTab !== 'resources' && (
          <div className="flex gap-2 flex-wrap">
            <Button variant="secondary" onClick={handlePreview}>
              Preview HTML
            </Button>
            <Button onClick={handleGeneratePDF} disabled={generating}>
              {generating ? 'Generating...' : 'Generate PDF'}
            </Button>
          </div>
        )}
      </div>

      {/* Tab Navigation */}
      <div className="flex gap-2 border-b border-gray-200 overflow-x-auto">
        {isEscalated && (
          <button
            onClick={() => setActiveTab('escalation')}
            className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px whitespace-nowrap ${
              activeTab === 'escalation'
                ? 'border-red-500 text-red-600'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            Safety Escalation
          </button>
        )}
        {!isEscalated && (
          <>
            <button
              onClick={() => setActiveTab('teacher')}
              className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px whitespace-nowrap ${
                activeTab === 'teacher'
                  ? 'border-indigo-500 text-indigo-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              Teacher 1-Pager
            </button>
            <button
              onClick={() => setActiveTab('parent')}
              className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px whitespace-nowrap ${
                activeTab === 'parent'
                  ? 'border-indigo-500 text-indigo-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              Parent Summary
            </button>
            <button
              onClick={() => setActiveTab('ep')}
              className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px whitespace-nowrap ${
                activeTab === 'ep'
                  ? 'border-indigo-500 text-indigo-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              EP Evidence Pack
            </button>
            <button
              onClick={() => setActiveTab('resources')}
              className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px whitespace-nowrap ${
                activeTab === 'resources'
                  ? 'border-indigo-500 text-indigo-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              Resources
            </button>
          </>
        )}
      </div>

      {/* Safety Escalation Export - for escalated cases */}
      {activeTab === 'escalation' && isEscalated && (
        <Card className="print:shadow-none print:border-none border-red-200">
          <CardHeader className="bg-red-600 text-white rounded-t-xl print:bg-gray-100 print:text-black">
            <h3 className="font-bold text-lg">Safety Escalation Report</h3>
          </CardHeader>
          <CardContent className="space-y-6 py-6">
            <div className="bg-red-50 border border-red-200 rounded-lg p-4">
              <p className="text-red-800 font-medium">
                This case has been identified as requiring immediate escalation.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <span className="text-gray-500">Pupil:</span>
                <span className="ml-2 font-medium">{caseData.pupilInitials}</span>
              </div>
              <div>
                <span className="text-gray-500">Year Group:</span>
                <span className="ml-2 font-medium">{caseData.yearGroup}</span>
              </div>
              <div>
                <span className="text-gray-500">School:</span>
                <span className="ml-2 font-medium">{caseData.school?.name}</span>
              </div>
              <div>
                <span className="text-gray-500">Key Adults:</span>
                <span className="ml-2 font-medium">{caseData.keyAdults || 'Not specified'}</span>
              </div>
            </div>

            <div>
              <h4 className="font-semibold text-gray-900 mb-3">Safety Concerns Identified</h4>
              <div className="space-y-2">
                {caseData.safetyTriage?.immediateRisk && (
                  <div className="flex items-center gap-2 text-red-700">
                    <span className="w-2 h-2 bg-red-500 rounded-full"></span>
                    Immediate risk to self or others
                  </div>
                )}
                {caseData.safetyTriage?.weaponsOrSeriousHarm && (
                  <div className="flex items-center gap-2 text-red-700">
                    <span className="w-2 h-2 bg-red-500 rounded-full"></span>
                    Weapons or serious harm incidents
                  </div>
                )}
                {caseData.safetyTriage?.missingEpisodes && (
                  <div className="flex items-center gap-2 text-red-700">
                    <span className="w-2 h-2 bg-red-500 rounded-full"></span>
                    Missing episodes or absconding
                  </div>
                )}
                {caseData.safetyTriage?.safeguardingConcern && (
                  <div className="flex items-center gap-2 text-red-700">
                    <span className="w-2 h-2 bg-red-500 rounded-full"></span>
                    Safeguarding concern
                  </div>
                )}
              </div>
            </div>

            {caseData.safetyTriage?.notes && (
              <div>
                <h4 className="font-semibold text-gray-900 mb-2">Additional Notes</h4>
                <p className="text-gray-700 bg-gray-50 p-3 rounded">{caseData.safetyTriage.notes}</p>
              </div>
            )}

            <div className="border-t pt-4">
              <h4 className="font-semibold text-gray-900 mb-2">Recommended Actions</h4>
              <ul className="list-disc list-inside text-gray-700 space-y-1">
                <li>Refer to Designated Safeguarding Lead (DSL) immediately</li>
                <li>Consider referral to CAMHS or crisis team if mental health concerns</li>
                <li>Document all concerns and actions taken</li>
                <li>Ensure appropriate adult supervision</li>
                <li>Follow school safeguarding policy</li>
              </ul>
            </div>

            <div className="border-t pt-4 text-xs text-gray-500">
              <p>Generated: {new Date().toLocaleString()}</p>
              <p>This is a confidential document.</p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Teacher 1-Pager */}
      {activeTab === 'teacher' && (
        <Card className="print:shadow-none print:border-none">
          <CardHeader className="bg-indigo-600 text-white rounded-t-xl print:bg-gray-100 print:text-black">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-lg">Support Plan: {caseData.pupilInitials}</h3>
              <span className="text-sm opacity-90">{caseData.yearGroup} | {caseData.school.name}</span>
            </div>
          </CardHeader>
          <CardContent className="space-y-6 py-6">
            {/* Understanding the Needs */}
            <div>
              <h4 className="font-semibold text-gray-900 mb-3">Understanding {caseData.pupilInitials}&apos;s Needs</h4>
              <div className="space-y-3">
                {caseData.hypotheses.map(h => (
                  <div key={h.hypothesisId} className="bg-purple-50 border-l-4 border-purple-500 p-3 rounded-r">
                    <p className="font-medium text-purple-800">{getHypothesisLabel(h.hypothesisId)}</p>
                    <p className="text-sm text-purple-700 mt-1">
                      {HYPOTHESIS_NEED_SUMMARIES[h.hypothesisId] || h.rationale}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Key Strategies */}
            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
              <h4 className="font-semibold text-yellow-800 mb-3">Key Strategies</h4>
              <div className="space-y-6">
                {caseData.plan?.actions.map((action, index) => {
                  const strategy = selectedStrategies.find(s => s.id === action.strategyId)
                  return (
                    <div key={action.strategyId} className="border-b border-yellow-200 pb-4 last:border-0 last:pb-0">
                      <p className="font-medium text-gray-900 text-lg">{index + 1}. {action.strategyName}</p>
                      <div className="grid grid-cols-2 gap-2 text-sm text-gray-700 mt-2">
                        <div><span className="font-medium">Who:</span> {action.who || 'Not specified'}</div>
                        <div><span className="font-medium">When:</span> {action.when || 'Not specified'}</div>
                        <div><span className="font-medium">Frequency:</span> {action.frequency || 'Not specified'}</div>
                        <div><span className="font-medium">Duration:</span> {action.dose || 'Not specified'}</div>
                      </div>

                      {/* Why It Helps */}
                      {strategy?.whyItHelps && (
                        <div className="bg-green-50 border-l-4 border-green-500 p-3 rounded-r mt-3">
                          <p className="text-sm font-medium text-green-800">Why this helps:</p>
                          <p className="text-sm text-green-700">{strategy.whyItHelps}</p>
                        </div>
                      )}

                      {/* How To */}
                      {strategy && strategy.howTo.length > 0 && (
                        <div className="mt-3">
                          <p className="text-sm font-medium text-gray-700 mb-1">How to do it:</p>
                          <ul className="list-disc list-inside text-sm text-gray-600 space-y-1">
                            {strategy.howTo.map((step, i) => (
                              <li key={i}>{step}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {/* Script */}
                      {action.script && (
                        <div className="bg-blue-50 border border-blue-200 rounded p-2 mt-3">
                          <p className="text-sm font-medium text-blue-800">What to say:</p>
                          <p className="text-sm text-blue-700 italic">&ldquo;{action.script}&rdquo;</p>
                        </div>
                      )}

                      {/* What To Expect */}
                      {strategy?.whatToExpect && (
                        <div className="bg-blue-50 border-l-4 border-blue-500 p-3 rounded-r mt-3">
                          <p className="text-sm font-medium text-blue-800">What to expect:</p>
                          <p className="text-sm text-blue-700">{strategy.whatToExpect}</p>
                        </div>
                      )}

                      {/* How To Introduce */}
                      {strategy?.howToIntroduce && (
                        <div className="bg-amber-50 border-l-4 border-amber-500 p-3 rounded-r mt-3">
                          <p className="text-sm font-medium text-amber-800">How to introduce positively:</p>
                          <p className="text-sm text-amber-700">{strategy.howToIntroduce}</p>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Next Steps */}
            <div className="bg-sky-50 border-2 border-sky-200 rounded-lg p-4">
              <h4 className="font-semibold text-sky-800 mb-3">Next Steps</h4>
              <div className="space-y-3">
                <div className="flex items-start gap-3">
                  <div className="bg-sky-600 text-white w-6 h-6 rounded-full flex items-center justify-center text-sm font-bold flex-shrink-0">1</div>
                  <div>
                    <p className="font-medium text-gray-900">This week</p>
                    <p className="text-sm text-gray-600">Set up the strategies. Ensure all staff understand the approaches.</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <div className="bg-sky-600 text-white w-6 h-6 rounded-full flex items-center justify-center text-sm font-bold flex-shrink-0">2</div>
                  <div>
                    <p className="font-medium text-gray-900">Daily</p>
                    <p className="text-sm text-gray-600">Implement strategies consistently. Record the agreed measures.</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <div className="bg-sky-600 text-white w-6 h-6 rounded-full flex items-center justify-center text-sm font-bold flex-shrink-0">3</div>
                  <div>
                    <p className="font-medium text-gray-900">Weekly</p>
                    <p className="text-sm text-gray-600">Brief catch-up between key adults to share what&apos;s working.</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <div className="bg-sky-600 text-white w-6 h-6 rounded-full flex items-center justify-center text-sm font-bold flex-shrink-0">4</div>
                  <div>
                    <p className="font-medium text-gray-900">At review (4-6 weeks)</p>
                    <p className="text-sm text-gray-600">Formally review progress. Is it helping? Do we need to try something different?</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Tracking */}
            <div className="border-t pt-4">
              <h4 className="font-semibold text-gray-900 mb-2">Track Progress</h4>
              <div className="grid grid-cols-2 gap-4 text-sm">
                {caseData.plan?.measures?.map(m => (
                  <div key={m.measureId} className="flex items-center gap-2">
                    <div className="w-4 h-4 border border-gray-300 rounded"></div>
                    <span>{m.measureId.replace('MEAS_', '').replace(/_/g, ' ').toLowerCase()}</span>
                    <Badge variant="default">{m.frequency}</Badge>
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Parent Summary */}
      {activeTab === 'parent' && (
        <Card className="print:shadow-none print:border-none">
          <CardHeader className="bg-green-600 text-white rounded-t-xl print:bg-gray-100 print:text-black">
            <h3 className="font-bold text-lg">Support Plan Summary for Parents/Carers</h3>
          </CardHeader>
          <CardContent className="space-y-6 py-6">
            <div className="bg-green-50 rounded-lg p-4">
              <p className="text-gray-700">
                Dear Parent/Carer,
              </p>
              <p className="text-gray-700 mt-4">
                Following our recent discussions, we have put together a plan to support {caseData.pupilInitials}.
                This letter explains what we understand about what {caseData.pupilInitials} needs, what we&apos;re going to try, and what you might notice as things improve.
              </p>
            </div>

            {/* What we understand */}
            <div>
              <h4 className="font-semibold text-gray-900 mb-3">What we understand about {caseData.pupilInitials}&apos;s needs</h4>
              <div className="space-y-3">
                {caseData.hypotheses.map(h => {
                  const parentDescriptions: Record<string, string> = {
                    DEMAND_EXCEEDS_SKILL: "Some things at school might feel a bit too hard right now. This isn't about trying harder - it's about finding the right level so your child can experience success.",
                    THREAT_AVOIDANCE: "School might sometimes feel overwhelming or unsafe for your child. We're focusing on helping them feel calmer and more secure.",
                    SENSORY_OVERLOAD: "Your child might experience sounds, lights, or busy spaces more intensely than others. We're making adjustments to help.",
                    SOCIAL_MISMATCH: "Social situations at school can be confusing for your child. We're providing extra support and clear guidance.",
                    EXEC_FUNCTION_INITIATION: "Your child might find it hard to get started on tasks or stay organised. This isn't about being lazy - their brain just works differently.",
                    INSTRUCTIONAL_MISMATCH: "Your child might learn differently from how information is usually taught. We're adapting our approach.",
                    STRESS_CONTEXT: "Things happening outside school might be affecting how your child copes. We're being mindful of this."
                  }
                  return (
                    <div key={h.hypothesisId} className="bg-purple-50 border-l-4 border-purple-400 p-3 rounded-r">
                      <p className="font-medium text-purple-800">{getHypothesisLabel(h.hypothesisId)}</p>
                      <p className="text-sm text-purple-700 mt-1">{parentDescriptions[h.hypothesisId] || h.rationale}</p>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* What we're doing */}
            <div>
              <h4 className="font-semibold text-gray-900 mb-3">What we&apos;re going to do at school</h4>
              <div className="space-y-4">
                {selectedStrategies.map((strategy, index) => (
                  <div key={strategy.id} className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                    <p className="font-medium text-gray-900">{index + 1}. {strategy.name}</p>
                    {strategy.whyItHelps && (
                      <p className="text-sm text-gray-600 mt-2">
                        <span className="font-medium">Why this helps:</span> {strategy.whyItHelps.split('.').slice(0, 2).join('.')}.
                      </p>
                    )}
                    {strategy.whatToExpect && (
                      <div className="bg-blue-50 border-l-4 border-blue-400 p-2 rounded-r mt-2">
                        <p className="text-sm text-blue-800">
                          <span className="font-medium">What you might notice:</span> {strategy.whatToExpect.split('.').slice(0, 2).join('.')}.
                        </p>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* How you can help */}
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
              <h4 className="font-semibold text-amber-800 mb-2">How you can help at home</h4>
              <ul className="list-disc list-inside text-gray-700 space-y-1">
                <li><strong>Talk positively about school</strong> - even small things like &quot;I wonder what you&apos;ll do today?&quot;</li>
                <li><strong>Keep us in the loop</strong> - if anything changes at home, please let us know</li>
                <li><strong>Celebrate small wins</strong> - notice and praise effort, not just achievement</li>
                <li><strong>Keep mornings calm</strong> - a predictable routine helps reduce anxiety</li>
              </ul>
            </div>

            {/* What happens next */}
            <div>
              <h4 className="font-semibold text-gray-900 mb-3">What happens next</h4>
              <div className="border-l-4 border-green-500 pl-4 space-y-3">
                <div>
                  <p className="font-medium text-gray-900">Now</p>
                  <p className="text-sm text-gray-600">Staff are briefed on the strategies and will start using them straight away.</p>
                </div>
                <div>
                  <p className="font-medium text-gray-900">Each day</p>
                  <p className="text-sm text-gray-600">We&apos;ll be implementing the strategies consistently and tracking how things are going.</p>
                </div>
                <div>
                  <p className="font-medium text-gray-900">At review (4-6 weeks)</p>
                  <p className="text-sm text-gray-600">We&apos;ll formally review progress and contact you. Is it helping? Do we need to try something different?</p>
                </div>
              </div>
            </div>

            <div className="bg-green-50 rounded-lg p-4">
              <p className="text-gray-700">
                <strong>Questions?</strong> Please don&apos;t hesitate to get in touch if you&apos;d like to discuss anything about this plan.
              </p>
              <p className="text-gray-700 mt-2">Kind regards,<br/>The {caseData.school.name} SEND Team</p>
            </div>

            <div className="border-t pt-4 text-sm text-gray-500">
              <p>Date: {new Date().toLocaleDateString()}</p>
              <p>School: {caseData.school.name}</p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* EP Evidence Pack */}
      {activeTab === 'ep' && (
        <Card className="print:shadow-none print:border-none">
          <CardHeader className="bg-purple-600 text-white rounded-t-xl print:bg-gray-100 print:text-black">
            <h3 className="font-bold text-lg">EP Referral Evidence Pack</h3>
          </CardHeader>
          <CardContent className="space-y-6 py-6 text-sm">
            <div className="grid grid-cols-2 gap-4 border-b pb-4">
              <div>
                <span className="text-gray-500">Pupil:</span>
                <span className="ml-2 font-medium">{caseData.pupilInitials}</span>
              </div>
              <div>
                <span className="text-gray-500">Year Group:</span>
                <span className="ml-2 font-medium">{caseData.yearGroup}</span>
              </div>
              <div>
                <span className="text-gray-500">School:</span>
                <span className="ml-2 font-medium">{caseData.school.name}</span>
              </div>
              <div>
                <span className="text-gray-500">Key Focus:</span>
                <span className="ml-2 font-medium">
                  {caseData.hypotheses.length > 0
                    ? caseData.hypotheses.map(h => getHypothesisLabel(h.hypothesisId)).join(', ')
                    : 'Not specified'}
                </span>
              </div>
            </div>

            {/* Safety Triage */}
            <div>
              <h4 className="font-semibold text-gray-900 mb-2">1. Safety Triage</h4>
              {caseData.safetyTriage && (
                <div className="bg-gray-50 p-3 rounded">
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>Immediate risk: {caseData.safetyTriage.immediateRisk ? 'Yes' : 'No'}</div>
                    <div>Weapons/serious harm: {caseData.safetyTriage.weaponsOrSeriousHarm ? 'Yes' : 'No'}</div>
                    <div>Missing episodes: {caseData.safetyTriage.missingEpisodes ? 'Yes' : 'No'}</div>
                    <div>Safeguarding: {caseData.safetyTriage.safeguardingConcern ? 'Yes' : 'No'}</div>
                  </div>
                  {caseData.safetyTriage.notes && (
                    <p className="mt-2 text-gray-600">{caseData.safetyTriage.notes}</p>
                  )}
                  <p className="mt-2">
                    <Badge variant={caseData.safetyTriage.outcome === 'CONTINUE' ? 'success' : 'danger'}>
                      Outcome: {caseData.safetyTriage.outcome}
                    </Badge>
                  </p>
                </div>
              )}
            </div>

            {/* Consultation Responses */}
            <div>
              <h4 className="font-semibold text-gray-900 mb-2">2. Consultation Responses</h4>
              {caseData.consultation?.pathwaySpecific && (
                <div className="bg-gray-50 p-3 rounded space-y-3">
                  {Object.entries(caseData.consultation.pathwaySpecific).map(([key, value]) => (
                    <div key={key}>
                      <p className="text-xs text-gray-500 uppercase">{key.replace(/([A-Z])/g, ' $1').trim()}</p>
                      <p className="text-gray-700">
                        {Array.isArray(value) ? value.join(', ') : String(value)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Hypotheses */}
            <div>
              <h4 className="font-semibold text-gray-900 mb-2">3. Working Hypotheses</h4>
              <div className="space-y-3">
                {caseData.hypotheses.map(h => (
                  <div key={h.hypothesisId} className="bg-gray-50 p-3 rounded">
                    <p className="font-medium">{getHypothesisLabel(h.hypothesisId)}</p>
                    <p className="text-gray-600 mt-1">{h.rationale}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Intervention Plan */}
            <div>
              <h4 className="font-semibold text-gray-900 mb-2">4. Intervention Plan</h4>
              <div className="space-y-3">
                {caseData.plan?.actions.map((action, index) => {
                  const strategy = selectedStrategies.find(s => s.id === action.strategyId)
                  return (
                    <div key={action.strategyId} className="bg-gray-50 p-3 rounded">
                      <p className="font-medium">{index + 1}. {action.strategyName}</p>
                      <table className="w-full text-xs mt-2">
                        <tbody>
                          <tr>
                            <td className="py-1 pr-4 text-gray-500">Who:</td>
                            <td className="py-1">{action.who || 'Not specified'}</td>
                            <td className="py-1 pr-4 text-gray-500 pl-4">When:</td>
                            <td className="py-1">{action.when || 'Not specified'}</td>
                          </tr>
                          <tr>
                            <td className="py-1 pr-4 text-gray-500">Frequency:</td>
                            <td className="py-1">{action.frequency || 'Not specified'}</td>
                            <td className="py-1 pr-4 text-gray-500 pl-4">Duration:</td>
                            <td className="py-1">{action.dose || 'Not specified'}</td>
                          </tr>
                        </tbody>
                      </table>
                      {action.script && (
                        <p className="text-gray-600 mt-2 italic text-xs">
                          Script: &ldquo;{action.script}&rdquo;
                        </p>
                      )}
                      {strategy && (
                        <ul className="list-disc list-inside text-gray-600 mt-2">
                          {strategy.howTo.map((step, i) => (
                            <li key={i}>{step}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Measures */}
            <div>
              <h4 className="font-semibold text-gray-900 mb-2">5. Progress Monitoring</h4>
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b">
                    <th className="py-2">Measure</th>
                    <th className="py-2">Frequency</th>
                  </tr>
                </thead>
                <tbody>
                  {caseData.plan?.measures?.map(m => (
                    <tr key={m.measureId} className="border-b">
                      <td className="py-2">{m.measureId.replace('MEAS_', '').replace(/_/g, ' ')}</td>
                      <td className="py-2">{m.frequency}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* 2-Week Summary */}
            {summaryData && summaryData.summaries.length > 0 && summaryData.totalEntries > 0 && (
              <div>
                <h4 className="font-semibold text-gray-900 mb-2">6. Two-Week Progress Summary</h4>
                <div className="bg-gray-50 p-3 rounded space-y-4">
                  {/* Overall Stats */}
                  <div className="flex gap-6 text-sm">
                    <div>
                      <span className="text-gray-500">Total Entries:</span>
                      <span className="ml-1 font-medium">{summaryData.totalEntries}</span>
                    </div>
                    {summaryData.overallFidelity !== null && (
                      <div>
                        <span className="text-gray-500">Fidelity Rate:</span>
                        <span className={`ml-1 font-medium ${
                          summaryData.overallFidelity >= 80 ? 'text-green-600' :
                          summaryData.overallFidelity >= 60 ? 'text-yellow-600' : 'text-red-600'
                        }`}>
                          {summaryData.overallFidelity.toFixed(0)}%
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Per-measure summaries */}
                  <div className="space-y-3">
                    {summaryData.summaries.map((summary) => (
                      <div key={summary.measureId} className="border-t border-gray-200 pt-3">
                        <div className="flex items-center justify-between">
                          <span className="font-medium text-gray-900">{summary.measureName}</span>
                          <TrendBadge direction={summary.direction} label={summary.directionLabel} />
                        </div>
                        <div className="mt-2 grid grid-cols-3 gap-2 text-xs">
                          <div>
                            <span className="text-gray-500">Entries:</span>
                            <span className="ml-1">{summary.entryCount}</span>
                          </div>
                          {summary.measureType === 'NUMBER' && summary.firstWeekAvg !== null && (
                            <>
                              <div>
                                <span className="text-gray-500">Wk1:</span>
                                <span className="ml-1">{summary.firstWeekAvg.toFixed(1)}</span>
                              </div>
                              <div>
                                <span className="text-gray-500">Wk2:</span>
                                <span className="ml-1">{summary.secondWeekAvg?.toFixed(1) || '-'}</span>
                              </div>
                            </>
                          )}
                          {summary.fidelityRate !== null && (
                            <div className="col-span-2">
                              <span className="text-gray-500">Fidelity:</span>
                              <span className="ml-1">{summary.fidelityRate.toFixed(0)}%</span>
                            </div>
                          )}
                        </div>
                        {summary.dataPoints.length >= 2 && (
                          <div className="mt-2">
                            <Sparkline
                              data={summary.dataPoints.map(d => d.value)}
                              width={200}
                              height={24}
                              showDots={false}
                              lowerIsBetter={['MEAS_INCIDENT_COUNT', 'MEAS_RECOVERY_TIME', 'MEAS_DISTRESS_RATING'].includes(summary.measureId)}
                            />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            <div className="border-t pt-4 text-xs text-gray-500">
              <p>Generated: {new Date().toLocaleString()}</p>
              <p>This document was generated using the While You Wait: EP Pack tool.</p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Resources Tab */}
      {activeTab === 'resources' && (
        <PrintableResources
          pupilInitials={caseData.pupilInitials}
          actions={caseData.plan?.actions || []}
          strategies={strategies}
        />
      )}

      {/* Previously Generated Exports */}
      {recentExportsForTab.length > 0 && (
        <Card>
          <CardHeader>
            <h3 className="font-semibold text-gray-900">
              Previously Generated ({EXPORT_TYPE_LABELS[currentExportType]})
            </h3>
          </CardHeader>
          <CardContent className="py-4">
            <div className="space-y-2">
              {recentExportsForTab.map(exp => (
                <div key={exp.id} className="flex items-center justify-between py-2 border-b last:border-0">
                  <div>
                    <p className="text-sm font-medium text-gray-900">
                      {new Date(exp.createdAt).toLocaleDateString('en-GB', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                    <p className="text-xs text-gray-500">{exp.id.substring(0, 8)}...</p>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handleDownload(exp.id)}
                  >
                    Download
                  </Button>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* All Exports History */}
      {exports.length > 0 && (
        <details className="group">
          <summary className="cursor-pointer text-sm text-gray-600 hover:text-gray-900">
            View all exports ({exports.length})
          </summary>
          <div className="mt-4 bg-gray-50 rounded-lg p-4">
            <div className="space-y-2">
              {exports.map(exp => (
                <div key={exp.id} className="flex items-center justify-between py-2 border-b last:border-0 border-gray-200">
                  <div className="flex items-center gap-3">
                    <Badge variant={exp.type === 'SAFETY_ESCALATION' ? 'danger' : 'default'}>
                      {EXPORT_TYPE_LABELS[exp.type]}
                    </Badge>
                    <span className="text-sm text-gray-600">
                      {new Date(exp.createdAt).toLocaleDateString('en-GB', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handleDownload(exp.id)}
                  >
                    Download
                  </Button>
                </div>
              ))}
            </div>
          </div>
        </details>
      )}

      {/* Navigation to entries for active plans */}
      {!isEscalated && caseData.plan?.measures && caseData.plan.measures.length > 0 && (
        <Card>
          <CardContent className="py-4">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
              <div>
                <h4 className="font-medium text-gray-900">Ready to start tracking?</h4>
                <p className="text-sm text-gray-600">Record measure entries as the plan is implemented.</p>
              </div>
              <Button onClick={() => router.push(`/cases/${caseId}/entries`)}>
                Go to Entries
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
