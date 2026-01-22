'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button, Card, CardHeader, CardContent, Input, Select } from '@/components/ui'
import { PATHWAYS, YEAR_GROUPS } from '@/lib/constants'

export default function NewCasePage() {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setLoading(true)
    setError('')

    const formData = new FormData(e.currentTarget)
    const data = {
      pupilInitials: formData.get('pupilInitials'),
      yearGroup: formData.get('yearGroup'),
      pathway: formData.get('pathway'),
      schoolName: formData.get('schoolName'),
    }

    try {
      const res = await fetch('/api/cases', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      })

      if (!res.ok) {
        const errorData = await res.json()
        throw new Error(errorData.error || 'Failed to create case')
      }

      const newCase = await res.json()
      router.push(`/cases/${newCase.id}/triage`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900">Start New Consultation</h1>
        <p className="text-gray-600 mt-1">
          Enter basic details to begin the guided consultation process.
        </p>
      </div>

      <Card>
        <CardHeader>
          <h2 className="font-semibold text-lg">Pupil Details</h2>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-6">
            {error && (
              <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
                {error}
              </div>
            )}

            <Input
              id="pupilInitials"
              name="pupilInitials"
              label="Pupil Initials"
              placeholder="e.g., JB"
              required
              maxLength={5}
              helpText="Use initials only - no full names for data protection"
            />

            <Select
              id="yearGroup"
              name="yearGroup"
              label="Year Group"
              required
              options={YEAR_GROUPS.map(y => ({ value: y, label: y }))}
            />

            <Select
              id="pathway"
              name="pathway"
              label="Primary Concern"
              required
              options={PATHWAYS.map(p => ({
                value: p.id,
                label: `${p.label} - ${p.description}`,
              }))}
            />

            <Input
              id="schoolName"
              name="schoolName"
              label="School Name"
              placeholder="Enter school name"
              required
            />

            <div className="flex gap-4 pt-4">
              <Button
                type="button"
                variant="secondary"
                onClick={() => router.back()}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={loading}>
                {loading ? 'Creating...' : 'Start Consultation'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
