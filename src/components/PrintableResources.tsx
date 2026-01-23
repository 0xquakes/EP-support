'use client'

import { useState, useRef } from 'react'
import { Button, Card, CardHeader, CardContent } from '@/components/ui'

interface Strategy {
  id: string
  name: string
  scriptTemplates: string[]
}

interface PlanAction {
  strategyId: string
  strategyName: string
  script: string
}

interface PrintableResourcesProps {
  pupilInitials: string
  actions: PlanAction[]
  strategies: Strategy[]
}

// Map strategies to resource types
const STRATEGY_RESOURCES: Record<string, string[]> = {
  'STRAT_VISUAL_SCHEDULE': ['now-next', 'visual-schedule'],
  'STRAT_FIRST_THEN_BOARD': ['first-then'],
  'STRAT_CALM_DOWN_TOOLKIT': ['calm-toolkit', 'emotion-scale'],
  'STRAT_EMOTIONAL_VOCABULARY': ['emotion-scale', 'feelings-check'],
  'STRAT_LOW_AROUSAL_SCRIPT': ['staff-script-card'],
  'STRAT_SAFE_SPACE_ACCESS': ['exit-card', 'safe-space-card'],
  'STRAT_SCRIPTED_TRANSITION': ['transition-card'],
  'STRAT_MOVEMENT_BREAKS': ['movement-break-card'],
  'STRAT_VISUAL_TIMER': ['timer-guide'],
  'STRAT_CHUNKED_INSTRUCTIONS': ['staff-script-card'],
  'STRAT_REDUCED_LANGUAGE': ['staff-script-card'],
  'STRAT_PREDICTABLE_ROUTINE': ['visual-schedule'],
  'STRAT_RESTORATIVE_CHECK_IN': ['check-in-card'],
  'STRAT_POSITIVE_PHRASING': ['staff-script-card'],
  'STRAT_DEMAND_REDUCTION': ['first-then'],
  'STRAT_MEET_AND_GREET': ['greeting-card'],
}

interface ResourceCardProps {
  title: string
  children: React.ReactNode
  onPrint: () => void
}

function ResourceCard({ title, children, onPrint }: ResourceCardProps) {
  return (
    <div className="border border-gray-200 rounded-lg overflow-hidden">
      <div className="bg-gray-50 px-4 py-2 flex justify-between items-center border-b">
        <h4 className="font-medium text-gray-900">{title}</h4>
        <Button variant="secondary" size="sm" onClick={onPrint}>
          Print
        </Button>
      </div>
      <div className="p-4">
        {children}
      </div>
    </div>
  )
}

export function PrintableResources({ pupilInitials, actions, strategies }: PrintableResourcesProps) {
  const [customName, setCustomName] = useState(pupilInitials)
  const printRef = useRef<HTMLDivElement>(null)

  // Get selected strategy IDs
  const selectedStrategyIds = actions.map(a => a.strategyId)

  // Determine which resources to show
  const resourceTypes = new Set<string>()
  selectedStrategyIds.forEach(id => {
    const resources = STRATEGY_RESOURCES[id] || []
    resources.forEach(r => resourceTypes.add(r))
  })

  // Get scripts from actions
  const scriptsFromActions = actions
    .filter(a => a.script)
    .map(a => ({ name: a.strategyName, script: a.script }))

  // Print a specific resource
  const handlePrint = (elementId: string) => {
    const element = document.getElementById(elementId)
    if (!element) return

    const printWindow = window.open('', '_blank')
    if (!printWindow) return

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Print Resource</title>
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            padding: 20mm;
          }
          @media print {
            body { padding: 10mm; }
          }
        </style>
      </head>
      <body>
        ${element.innerHTML}
      </body>
      </html>
    `)
    printWindow.document.close()
    printWindow.print()
  }

  return (
    <div className="space-y-6">
      {/* Customization */}
      <Card>
        <CardHeader>
          <h3 className="font-semibold">Personalize Resources</h3>
          <p className="text-sm text-gray-500">
            Customize how the pupil&apos;s name appears on printed resources
          </p>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-4">
            <label className="text-sm font-medium text-gray-700">Name to use:</label>
            <input
              type="text"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              className="border border-gray-300 rounded-md px-3 py-2 text-sm w-48"
              placeholder="Enter name or initials"
            />
          </div>
        </CardContent>
      </Card>

      {/* Visual Supports */}
      {(resourceTypes.has('now-next') || resourceTypes.has('visual-schedule') || resourceTypes.has('first-then')) && (
        <Card>
          <CardHeader>
            <h3 className="font-semibold text-indigo-800">Visual Supports</h3>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Now-Next Board */}
            {resourceTypes.has('now-next') && (
              <ResourceCard title="Now-Next Board" onPrint={() => handlePrint('now-next-board')}>
                <div id="now-next-board" className="bg-white">
                  <div className="text-center mb-4">
                    <h2 className="text-xl font-bold text-indigo-600">{customName}&apos;s Now-Next Board</h2>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="border-4 border-blue-500 rounded-xl p-6 text-center min-h-[150px]">
                      <div className="bg-blue-500 text-white font-bold py-2 rounded-t-lg -mt-6 -mx-6 mb-4">NOW</div>
                      <div className="text-gray-400 text-lg">[Activity]</div>
                    </div>
                    <div className="border-4 border-green-500 rounded-xl p-6 text-center min-h-[150px]">
                      <div className="bg-green-500 text-white font-bold py-2 rounded-t-lg -mt-6 -mx-6 mb-4">NEXT</div>
                      <div className="text-gray-400 text-lg">[Activity]</div>
                    </div>
                  </div>
                  <p className="text-xs text-gray-500 mt-4 text-center">Use velcro or magnets to attach activity cards</p>
                </div>
              </ResourceCard>
            )}

            {/* First-Then Board */}
            {resourceTypes.has('first-then') && (
              <ResourceCard title="First-Then Board" onPrint={() => handlePrint('first-then-board')}>
                <div id="first-then-board" className="bg-white">
                  <div className="text-center mb-4">
                    <h2 className="text-xl font-bold text-purple-600">{customName}&apos;s First-Then Board</h2>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="border-4 border-orange-500 rounded-xl p-6 text-center min-h-[150px]">
                      <div className="bg-orange-500 text-white font-bold py-2 rounded-t-lg -mt-6 -mx-6 mb-4">FIRST</div>
                      <div className="text-gray-400 text-lg">[Work task]</div>
                    </div>
                    <div className="border-4 border-purple-500 rounded-xl p-6 text-center min-h-[150px]">
                      <div className="bg-purple-500 text-white font-bold py-2 rounded-t-lg -mt-6 -mx-6 mb-4">THEN</div>
                      <div className="text-gray-400 text-lg">[Reward]</div>
                    </div>
                  </div>
                  <p className="text-xs text-gray-500 mt-4 text-center">First complete the work, then enjoy the reward!</p>
                </div>
              </ResourceCard>
            )}

            {/* Visual Schedule Strip */}
            {resourceTypes.has('visual-schedule') && (
              <ResourceCard title="Visual Schedule Strip" onPrint={() => handlePrint('visual-schedule')}>
                <div id="visual-schedule" className="bg-white">
                  <div className="text-center mb-4">
                    <h2 className="text-xl font-bold text-teal-600">{customName}&apos;s Schedule</h2>
                  </div>
                  <div className="flex flex-col gap-2">
                    {['Morning routine', 'Lesson 1', 'Break', 'Lesson 2', 'Lunch', 'Lesson 3', 'Home time'].map((item, i) => (
                      <div key={i} className="flex items-center gap-3 p-3 border-2 border-gray-200 rounded-lg">
                        <div className="w-8 h-8 bg-teal-100 rounded-full flex items-center justify-center text-teal-700 font-bold text-sm">
                          {i + 1}
                        </div>
                        <span className="text-gray-700">{item}</span>
                        <div className="ml-auto w-6 h-6 border-2 border-gray-300 rounded"></div>
                      </div>
                    ))}
                  </div>
                  <p className="text-xs text-gray-500 mt-4 text-center">Tick each item as completed. Customize with your own activities.</p>
                </div>
              </ResourceCard>
            )}
          </CardContent>
        </Card>
      )}

      {/* Regulation Tools */}
      {(resourceTypes.has('emotion-scale') || resourceTypes.has('calm-toolkit') || resourceTypes.has('feelings-check')) && (
        <Card>
          <CardHeader>
            <h3 className="font-semibold text-green-800">Regulation Tools</h3>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* 5-Point Emotion Scale */}
            {resourceTypes.has('emotion-scale') && (
              <ResourceCard title="5-Point Emotion Scale" onPrint={() => handlePrint('emotion-scale')}>
                <div id="emotion-scale" className="bg-white">
                  <div className="text-center mb-4">
                    <h2 className="text-xl font-bold text-green-600">How am I feeling?</h2>
                    <p className="text-sm text-gray-500">{customName}&apos;s feelings scale</p>
                  </div>
                  <div className="flex justify-between gap-2">
                    {[
                      { num: 1, label: 'Great', color: 'bg-green-500', emoji: '😊' },
                      { num: 2, label: 'OK', color: 'bg-lime-400', emoji: '🙂' },
                      { num: 3, label: 'Unsure', color: 'bg-yellow-400', emoji: '😐' },
                      { num: 4, label: 'Worried', color: 'bg-orange-400', emoji: '😟' },
                      { num: 5, label: 'Not OK', color: 'bg-red-500', emoji: '😢' },
                    ].map((item) => (
                      <div key={item.num} className="flex flex-col items-center">
                        <div className={`w-14 h-14 ${item.color} rounded-full flex items-center justify-center text-2xl`}>
                          {item.emoji}
                        </div>
                        <span className="font-bold text-lg mt-1">{item.num}</span>
                        <span className="text-xs text-gray-600">{item.label}</span>
                      </div>
                    ))}
                  </div>
                  <p className="text-xs text-gray-500 mt-4 text-center">Point to show how you&apos;re feeling</p>
                </div>
              </ResourceCard>
            )}

            {/* Calm-Down Toolkit Card */}
            {resourceTypes.has('calm-toolkit') && (
              <ResourceCard title="Calm-Down Toolkit" onPrint={() => handlePrint('calm-toolkit')}>
                <div id="calm-toolkit" className="bg-white">
                  <div className="text-center mb-4">
                    <h2 className="text-xl font-bold text-blue-600">{customName}&apos;s Calm-Down Toolkit</h2>
                    <p className="text-sm text-gray-500">Things that help me feel calmer</p>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    {[
                      { icon: '🧸', label: 'Fidget or stress ball' },
                      { icon: '🌬️', label: 'Deep breathing' },
                      { icon: '🎧', label: 'Listen to music' },
                      { icon: '📖', label: 'Read quietly' },
                      { icon: '🚶', label: 'Take a walk' },
                      { icon: '💭', label: 'Talk to adult' },
                      { icon: '🖍️', label: 'Draw or colour' },
                      { icon: '⏱️', label: 'Use timer' },
                    ].map((item, i) => (
                      <div key={i} className="flex items-center gap-2 p-2 border border-gray-200 rounded-lg">
                        <span className="text-2xl">{item.icon}</span>
                        <span className="text-sm text-gray-700">{item.label}</span>
                      </div>
                    ))}
                  </div>
                  <p className="text-xs text-gray-500 mt-4 text-center">Circle or highlight the ones that work for you</p>
                </div>
              </ResourceCard>
            )}

            {/* Feelings Check-In Card */}
            {resourceTypes.has('feelings-check') && (
              <ResourceCard title="Morning Check-In Card" onPrint={() => handlePrint('feelings-check')}>
                <div id="feelings-check" className="bg-white">
                  <div className="text-center mb-4">
                    <h2 className="text-xl font-bold text-amber-600">{customName}&apos;s Morning Check-In</h2>
                  </div>
                  <div className="space-y-4">
                    <div className="border-2 border-amber-200 rounded-lg p-4">
                      <p className="font-medium text-gray-700 mb-2">Today I am feeling...</p>
                      <div className="flex justify-around">
                        {['😊', '🙂', '😐', '😟', '😢'].map((emoji, i) => (
                          <div key={i} className="w-12 h-12 border-2 border-gray-300 rounded-full flex items-center justify-center text-2xl hover:bg-gray-50">
                            {emoji}
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="border-2 border-amber-200 rounded-lg p-4">
                      <p className="font-medium text-gray-700 mb-2">Something I want you to know:</p>
                      <div className="border-b-2 border-gray-300 h-8"></div>
                    </div>
                  </div>
                </div>
              </ResourceCard>
            )}
          </CardContent>
        </Card>
      )}

      {/* Exit & Safe Space Cards */}
      {(resourceTypes.has('exit-card') || resourceTypes.has('safe-space-card')) && (
        <Card>
          <CardHeader>
            <h3 className="font-semibold text-purple-800">Safe Space Resources</h3>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Exit Card */}
            {resourceTypes.has('exit-card') && (
              <ResourceCard title="Exit Card (Print & Laminate)" onPrint={() => handlePrint('exit-card')}>
                <div id="exit-card" className="bg-white">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="border-4 border-purple-500 rounded-xl p-4 text-center">
                      <div className="text-4xl mb-2">🚪</div>
                      <h3 className="font-bold text-purple-700 text-lg">I need a break</h3>
                      <p className="text-xs text-gray-600 mt-2">{customName}</p>
                    </div>
                    <div className="border-4 border-green-500 rounded-xl p-4 text-center">
                      <div className="text-4xl mb-2">✅</div>
                      <h3 className="font-bold text-green-700 text-lg">I&apos;m ready to come back</h3>
                      <p className="text-xs text-gray-600 mt-2">{customName}</p>
                    </div>
                  </div>
                  <p className="text-xs text-gray-500 mt-4 text-center">Print, cut, and laminate. Show card to leave/return.</p>
                </div>
              </ResourceCard>
            )}
          </CardContent>
        </Card>
      )}

      {/* Movement & Transition Cards */}
      {(resourceTypes.has('movement-break-card') || resourceTypes.has('transition-card')) && (
        <Card>
          <CardHeader>
            <h3 className="font-semibold text-orange-800">Movement & Transition Cards</h3>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Movement Break Cards */}
            {resourceTypes.has('movement-break-card') && (
              <ResourceCard title="Movement Break Cards" onPrint={() => handlePrint('movement-cards')}>
                <div id="movement-cards" className="bg-white">
                  <div className="text-center mb-4">
                    <h2 className="text-xl font-bold text-orange-600">{customName}&apos;s Movement Breaks</h2>
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    {[
                      { icon: '⭐', label: '10 Star Jumps' },
                      { icon: '🚶', label: 'Walk to office' },
                      { icon: '🧘', label: '5 Stretches' },
                      { icon: '🏃', label: 'Run on spot' },
                      { icon: '💪', label: '10 Arm circles' },
                      { icon: '🦵', label: '10 Leg lifts' },
                    ].map((item, i) => (
                      <div key={i} className="border-2 border-orange-300 rounded-lg p-3 text-center">
                        <span className="text-3xl">{item.icon}</span>
                        <p className="text-sm font-medium text-gray-700 mt-1">{item.label}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </ResourceCard>
            )}

            {/* Transition Card */}
            {resourceTypes.has('transition-card') && (
              <ResourceCard title="Transition Prompt Card" onPrint={() => handlePrint('transition-card')}>
                <div id="transition-card" className="bg-white">
                  <div className="border-4 border-teal-500 rounded-xl p-4">
                    <h3 className="font-bold text-teal-700 text-center text-lg mb-3">Time to Move!</h3>
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <span className="bg-teal-100 text-teal-700 w-6 h-6 rounded-full flex items-center justify-center text-sm font-bold">1</span>
                        <span className="text-gray-700">Stop what you&apos;re doing</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="bg-teal-100 text-teal-700 w-6 h-6 rounded-full flex items-center justify-center text-sm font-bold">2</span>
                        <span className="text-gray-700">Pack away quietly</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="bg-teal-100 text-teal-700 w-6 h-6 rounded-full flex items-center justify-center text-sm font-bold">3</span>
                        <span className="text-gray-700">Stand behind your chair</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="bg-teal-100 text-teal-700 w-6 h-6 rounded-full flex items-center justify-center text-sm font-bold">4</span>
                        <span className="text-gray-700">Wait for instruction</span>
                      </div>
                    </div>
                  </div>
                </div>
              </ResourceCard>
            )}
          </CardContent>
        </Card>
      )}

      {/* Staff Script Cards */}
      {(resourceTypes.has('staff-script-card') || scriptsFromActions.length > 0) && (
        <Card>
          <CardHeader>
            <h3 className="font-semibold text-blue-800">Staff Script Cards</h3>
            <p className="text-sm text-gray-500">Print and keep handy for quick reference</p>
          </CardHeader>
          <CardContent className="space-y-4">
            <ResourceCard title="Personalized Script Cards" onPrint={() => handlePrint('script-cards')}>
              <div id="script-cards" className="bg-white">
                <div className="text-center mb-4">
                  <h2 className="text-xl font-bold text-blue-600">Scripts for {customName}</h2>
                  <p className="text-sm text-gray-500">What to say in different situations</p>
                </div>
                <div className="space-y-3">
                  {scriptsFromActions.length > 0 ? (
                    scriptsFromActions.map((item, i) => (
                      <div key={i} className="border-2 border-blue-200 rounded-lg p-3 bg-blue-50">
                        <p className="text-xs font-medium text-blue-700 uppercase mb-1">{item.name}</p>
                        <p className="text-gray-800 italic">&ldquo;{item.script}&rdquo;</p>
                      </div>
                    ))
                  ) : (
                    // Default scripts based on common strategies
                    <>
                      <div className="border-2 border-blue-200 rounded-lg p-3 bg-blue-50">
                        <p className="text-xs font-medium text-blue-700 uppercase mb-1">During escalation</p>
                        <p className="text-gray-800 italic">&ldquo;I can see this is hard. You&apos;re safe. Take your time.&rdquo;</p>
                      </div>
                      <div className="border-2 border-blue-200 rounded-lg p-3 bg-blue-50">
                        <p className="text-xs font-medium text-blue-700 uppercase mb-1">Starting a task</p>
                        <p className="text-gray-800 italic">&ldquo;First, just do this one thing. Show me when done.&rdquo;</p>
                      </div>
                      <div className="border-2 border-blue-200 rounded-lg p-3 bg-blue-50">
                        <p className="text-xs font-medium text-blue-700 uppercase mb-1">Offering choice</p>
                        <p className="text-gray-800 italic">&ldquo;You can choose: ___ or ___. I&apos;ll wait here.&rdquo;</p>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </ResourceCard>

            {/* Low-Arousal Reminder Card */}
            <ResourceCard title="Low-Arousal Reminder" onPrint={() => handlePrint('low-arousal-card')}>
              <div id="low-arousal-card" className="bg-white">
                <div className="border-4 border-green-500 rounded-xl p-4">
                  <h3 className="font-bold text-green-700 text-center text-lg mb-3">When things are hard, remember:</h3>
                  <div className="space-y-2 text-sm">
                    <div className="flex items-center gap-2">
                      <span className="text-green-600">✓</span>
                      <span><strong>Less words</strong> - short phrases only</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-green-600">✓</span>
                      <span><strong>Slow pace</strong> - give processing time</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-green-600">✓</span>
                      <span><strong>Low position</strong> - crouch to eye level</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-green-600">✓</span>
                      <span><strong>Reduce audience</strong> - move others away</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-green-600">✓</span>
                      <span><strong>Wait 10+ seconds</strong> - before repeating</span>
                    </div>
                  </div>
                </div>
              </div>
            </ResourceCard>
          </CardContent>
        </Card>
      )}

      {/* No resources message */}
      {resourceTypes.size === 0 && scriptsFromActions.length === 0 && (
        <Card>
          <CardContent className="py-8 text-center">
            <p className="text-gray-500">
              No specific resources are suggested for the selected strategies.
              Resources are generated based on the strategies in your plan.
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
