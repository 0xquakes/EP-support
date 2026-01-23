import strategiesData from '../../data/strategies.json'

export interface Strategy {
  id: string
  name: string
  pathways: string[]
  hypotheses: string[]
  effort: 'LOW' | 'MEDIUM' | 'HIGH'
  description: string
  whyItHelps: string
  whatToExpect: string
  howToIntroduce: string
  howTo: string[]
  scriptTemplates: string[]
  pitfalls: string[]
  contraindications: string[]
  suggestedMeasures: string[]
}

export interface PlanAction {
  strategyId: string
  strategyName: string
  who: string
  when: string
  frequency: string
  dose: string
  script: string
  linkedMeasureIds: string[]
}

export const FREQUENCY_OPTIONS = [
  { value: 'EVERY_INCIDENT', label: 'Every incident' },
  { value: 'DAILY', label: 'Daily' },
  { value: '3X_DAILY', label: '3x daily' },
  { value: 'EACH_LESSON', label: 'Each lesson' },
  { value: 'TRANSITIONS', label: 'At transitions' },
  { value: 'AS_NEEDED', label: 'As needed / PRN' },
]

export const DOSE_OPTIONS = [
  { value: '5_MIN', label: '5 minutes' },
  { value: '10_MIN', label: '10 minutes' },
  { value: '15_MIN', label: '15 minutes' },
  { value: '20_MIN', label: '20 minutes' },
  { value: '30_MIN', label: '30 minutes' },
  { value: 'ONGOING', label: 'Ongoing / embedded' },
  { value: 'NA', label: 'N/A' },
]

export function getAllStrategies(): Strategy[] {
  return strategiesData.strategies as Strategy[]
}

/**
 * Get strategies matching the given hypotheses.
 * Now hypothesis-driven only (pathway parameter is optional/legacy).
 */
export function getStrategiesForContext(hypothesisIds: string[], pathway?: string): Strategy[] {
  const all = getAllStrategies()

  return all.filter(strategy => {
    // Strategy should match at least one selected hypothesis
    const matchesHypothesis = hypothesisIds.some(h => strategy.hypotheses.includes(h))

    // If pathway provided, also filter by it (legacy support)
    if (pathway) {
      return matchesHypothesis && strategy.pathways.includes(pathway)
    }

    return matchesHypothesis
  }).sort((a, b) => {
    // Sort by effort (LOW first), then by relevance (more hypothesis matches)
    const effortOrder = { LOW: 0, MEDIUM: 1, HIGH: 2 }
    const effortDiff = effortOrder[a.effort] - effortOrder[b.effort]
    if (effortDiff !== 0) return effortDiff

    // Count hypothesis matches
    const aMatches = hypothesisIds.filter(h => a.hypotheses.includes(h)).length
    const bMatches = hypothesisIds.filter(h => b.hypotheses.includes(h)).length
    return bMatches - aMatches
  })
}

export function getStrategyById(id: string): Strategy | undefined {
  return getAllStrategies().find(s => s.id === id)
}

export interface StrategyFilters {
  pathway?: string
  hypotheses?: string[]
  effort?: string
  searchTerm?: string
}

export function filterStrategies(filters: StrategyFilters): Strategy[] {
  let strategies = getAllStrategies()

  if (filters.pathway) {
    strategies = strategies.filter(s => s.pathways.includes(filters.pathway!))
  }

  if (filters.hypotheses && filters.hypotheses.length > 0) {
    strategies = strategies.filter(s =>
      filters.hypotheses!.some(h => s.hypotheses.includes(h))
    )
  }

  if (filters.effort) {
    strategies = strategies.filter(s => s.effort === filters.effort)
  }

  if (filters.searchTerm) {
    const term = filters.searchTerm.toLowerCase()
    strategies = strategies.filter(s =>
      s.name.toLowerCase().includes(term) ||
      s.description.toLowerCase().includes(term)
    )
  }

  // Sort by effort (LOW first)
  const effortOrder = { LOW: 0, MEDIUM: 1, HIGH: 2 }
  return strategies.sort((a, b) => effortOrder[a.effort] - effortOrder[b.effort])
}

// Deterministic pathway-specific decision rules
export interface DecisionRule {
  id: string
  pathway: string
  condition: string
  recommendation: string
  priority: 'MUST' | 'SHOULD' | 'CONSIDER'
}

export const PATHWAY_DECISION_RULES: DecisionRule[] = [
  // UNSAFE_ENGAGEMENT rules
  {
    id: 'UE_LOW_AROUSAL',
    pathway: 'UNSAFE_ENGAGEMENT',
    condition: 'Any hypothesis selected',
    recommendation: 'Include a low-arousal adult response strategy',
    priority: 'MUST',
  },
  {
    id: 'UE_SAFE_SPACE',
    pathway: 'UNSAFE_ENGAGEMENT',
    condition: 'Hypothesis includes SENSORY_OVERLOAD or THREAT_AVOIDANCE',
    recommendation: 'Consider designated safe space with exit protocol',
    priority: 'SHOULD',
  },
  {
    id: 'UE_VISUAL',
    pathway: 'UNSAFE_ENGAGEMENT',
    condition: 'Hypothesis includes EXEC_FUNCTION_INITIATION',
    recommendation: 'Include visual schedule or now-next board',
    priority: 'SHOULD',
  },

  // EBSA_ASD_MISMATCH rules
  {
    id: 'EBSA_MEET_GREET',
    pathway: 'EBSA_ASD_MISMATCH',
    condition: 'Any hypothesis selected',
    recommendation: 'Include planned meet and greet at arrival',
    priority: 'MUST',
  },
  {
    id: 'EBSA_REDUCED_TT',
    pathway: 'EBSA_ASD_MISMATCH',
    condition: 'Attendance below 50%',
    recommendation: 'Consider reduced timetable with build-up plan',
    priority: 'SHOULD',
  },
  {
    id: 'EBSA_SENSORY',
    pathway: 'EBSA_ASD_MISMATCH',
    condition: 'Hypothesis includes SENSORY_OVERLOAD',
    recommendation: 'Conduct environmental sensory audit',
    priority: 'MUST',
  },

  // ACADEMIC_DELAY rules
  {
    id: 'AD_PHONICS',
    pathway: 'ACADEMIC_DELAY',
    condition: 'Reading below phase 5 phonics',
    recommendation: 'Include explicit phonics instruction',
    priority: 'MUST',
  },
  {
    id: 'AD_CHUNKED',
    pathway: 'ACADEMIC_DELAY',
    condition: 'Hypothesis includes INSTRUCTIONAL_MISMATCH',
    recommendation: 'Include chunked instructions with check-ins',
    priority: 'SHOULD',
  },
  {
    id: 'AD_FLUENCY',
    pathway: 'ACADEMIC_DELAY',
    condition: 'Hypothesis includes DEMAND_EXCEEDS_SKILL',
    recommendation: 'Consider repeated reading for fluency',
    priority: 'CONSIDER',
  },
]

/**
 * Get decision rules applicable to the given hypotheses.
 * Now hypothesis-driven (pathway parameter is optional/legacy).
 */
export function getDecisionRulesForHypotheses(hypotheses: string[], pathway?: string): DecisionRule[] {
  return PATHWAY_DECISION_RULES.filter(rule => {
    // If pathway provided, filter by it (legacy support)
    if (pathway && rule.pathway !== pathway) return false

    // Check hypothesis conditions - rule must be relevant to at least one selected hypothesis
    const hypothesesInCondition = [
      'SENSORY_OVERLOAD',
      'THREAT_AVOIDANCE',
      'EXEC_FUNCTION_INITIATION',
      'INSTRUCTIONAL_MISMATCH',
      'DEMAND_EXCEEDS_SKILL',
    ]

    // Check if any of the rule's hypothesis conditions match
    let hasHypothesisCondition = false
    for (const h of hypothesesInCondition) {
      if (rule.condition.includes(h)) {
        hasHypothesisCondition = true
        if (!hypotheses.includes(h)) {
          return false // Rule requires a hypothesis we don't have
        }
      }
    }

    // If rule has "Any hypothesis selected" condition, it applies if we have any hypotheses
    if (rule.condition === 'Any hypothesis selected' && hypotheses.length > 0) {
      return true
    }

    // If rule has specific hypothesis conditions, only include if they match
    if (hasHypothesisCondition) {
      return true
    }

    // For rules without hypothesis conditions (like attendance-based), include them
    if (!hasHypothesisCondition && rule.condition !== 'Any hypothesis selected') {
      return true
    }

    return hypotheses.length > 0
  }).sort((a, b) => {
    const priorityOrder = { MUST: 0, SHOULD: 1, CONSIDER: 2 }
    return priorityOrder[a.priority] - priorityOrder[b.priority]
  })
}

// Legacy alias for backwards compatibility
export function getDecisionRulesForPathway(pathway: string, hypotheses: string[]): DecisionRule[] {
  return getDecisionRulesForHypotheses(hypotheses, pathway)
}
