'use client'

import { useState, useEffect } from 'react'
import { useRouter, useParams } from 'next/navigation'
import { Button, Card, CardHeader, CardContent, CardFooter, Textarea } from '@/components/ui'

interface TriageData {
  id?: string
  immediateRisk: boolean
  weaponsOrSeriousHarm: boolean
  missingEpisodes: boolean
  safeguardingConcern: boolean
  notes: string
  outcome: 'STOP_ESCALATE' | 'CONTINUE' | null
}

export default function TriagePage() {
  const router = useRouter()
  const params = useParams()
  const caseId = params.id as string

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [triage, setTriage] = useState<TriageData>({
    immediateRisk: false,
    weaponsOrSeriousHarm: false,
    missingEpisodes: false,
    safeguardingConcern: false,
    notes: '',
    outcome: null,
  })

  useEffect(() => {
    fetch(`/api/cases/${caseId}`)
      .then(res => res.json())
      .then(data => {
        if (data.safetyTriage) {
          setTriage({
            id: data.safetyTriage.id,
            immediateRisk: data.safetyTriage.immediateRisk,
            weaponsOrSeriousHarm: data.safetyTriage.weaponsOrSeriousHarm,
            missingEpisodes: data.safetyTriage.missingEpisodes,
            safeguardingConcern: data.safetyTriage.safeguardingConcern,
            notes: data.safetyTriage.notes || '',
            outcome: data.safetyTriage.outcome,
          })
        }
      })
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [caseId])

  const hasRisks = triage.immediateRisk || triage.weaponsOrSeriousHarm || triage.missingEpisodes || triage.safeguardingConcern

  const handleToggle = (field: keyof TriageData) => {
    setTriage(prev => ({
      ...prev,
      [field]: !prev[field],
    }))
  }

  const handleSave = async (outcome: 'STOP_ESCALATE' | 'CONTINUE') => {
    setSaving(true)
    try {
      const res = await fetch(`/api/cases/${caseId}/triage`, {
        method: triage.id ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          immediateRisk: triage.immediateRisk,
          weaponsOrSeriousHarm: triage.weaponsOrSeriousHarm,
          missingEpisodes: triage.missingEpisodes,
          safeguardingConcern: triage.safeguardingConcern,
          notes: triage.notes,
          outcome,
        }),
      })

      if (!res.ok) throw new Error('Failed to save triage')

      if (outcome === 'CONTINUE') {
        router.push(`/cases/${caseId}/consult`)
      } else {
        router.push(`/cases/${caseId}/export`)
      }
      router.refresh()
    } catch (error) {
      console.error(error)
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return <div className="text-center py-12 text-gray-500">Loading...</div>
  }

  const riskItems = [
    {
      field: 'immediateRisk' as const,
      label: 'Immediate risk to self or others',
      description: 'Active self-harm, suicidal ideation, or serious harm to others requiring immediate attention',
    },
    {
      field: 'weaponsOrSeriousHarm' as const,
      label: 'Weapons or serious harm incidents',
      description: 'Has brought or used a weapon, or caused serious injury to another person',
    },
    {
      field: 'missingEpisodes' as const,
      label: 'Missing episodes or absconding',
      description: 'Has left school without permission or gone missing',
    },
    {
      field: 'safeguardingConcern' as const,
      label: 'Safeguarding concern',
      description: 'Concerns about abuse, neglect, exploitation, or other safeguarding issues',
    },
  ]

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <h2 className="text-lg font-semibold">Safety Triage</h2>
          <p className="text-sm text-gray-600">
            Before proceeding, check for any immediate safety concerns that may require escalation.
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg">
            <p className="text-sm text-amber-800">
              <strong>Important:</strong> If any concerns are identified, ensure they are reported through
              appropriate channels (DSL, CAMHS, etc.) before or alongside this consultation.
            </p>
          </div>

          <div className="space-y-3">
            {riskItems.map(({ field, label, description }) => (
              <label
                key={field}
                className={`flex items-start gap-3 p-4 rounded-lg border cursor-pointer transition-colors ${
                  triage[field]
                    ? 'border-red-300 bg-red-50'
                    : 'border-gray-200 hover:border-gray-300'
                }`}
              >
                <input
                  type="checkbox"
                  checked={triage[field] as boolean}
                  onChange={() => handleToggle(field)}
                  className="mt-1 h-4 w-4 rounded border-gray-300 text-red-600 focus:ring-red-500"
                />
                <div>
                  <span className="font-medium text-gray-900">{label}</span>
                  <p className="text-sm text-gray-600">{description}</p>
                </div>
              </label>
            ))}
          </div>

          <Textarea
            id="notes"
            label="Additional notes (optional)"
            placeholder="Any other context about safety concerns..."
            value={triage.notes}
            onChange={(e) => setTriage(prev => ({ ...prev, notes: e.target.value }))}
          />
        </CardContent>
        <CardFooter>
          {hasRisks ? (
            <div className="w-full">
              <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-4">
                <p className="text-sm text-red-800">
                  <strong>Safety concerns identified.</strong> Please ensure these are addressed
                  through appropriate channels before or alongside this consultation.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-3">
                <Button
                  variant="danger"
                  onClick={() => handleSave('STOP_ESCALATE')}
                  disabled={saving}
                  className="flex-1"
                >
                  Stop &amp; Escalate
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => handleSave('CONTINUE')}
                  disabled={saving}
                  className="flex-1"
                >
                  Continue (concerns noted)
                </Button>
              </div>
            </div>
          ) : (
            <Button onClick={() => handleSave('CONTINUE')} disabled={saving} className="w-full sm:w-auto">
              {saving ? 'Saving...' : 'Continue to Consultation'}
            </Button>
          )}
        </CardFooter>
      </Card>
    </div>
  )
}
