import questionsUnsafe from '../../data/questions_unsafe.json'
import questionsEbsa from '../../data/questions_ebsa.json'
import questionsAcademic from '../../data/questions_academic.json'

export interface QuestionOption {
  id: string
  label: string
}

export interface Question {
  id: string
  prompt: string
  type: 'textarea' | 'radio' | 'multiselect'
  required: boolean
  helpText?: string
  placeholder?: string
  options?: QuestionOption[]
  conditional?: { field: string; value?: string; values?: string[] }
  sourcePathway?: string // Track which pathway a question came from
}

export interface QuestionSection {
  id: string
  title: string
  description?: string
  questions: Question[]
  sourcePathway?: string // Track which pathway a section came from
}

export interface PathwayQuestions {
  version: number
  pathway: string
  title: string
  sections: QuestionSection[]
}

export function getQuestionsForPathway(pathway: string): PathwayQuestions {
  switch (pathway) {
    case 'UNSAFE_ENGAGEMENT':
      return questionsUnsafe as PathwayQuestions
    case 'EBSA_ASD_MISMATCH':
      return questionsEbsa as PathwayQuestions
    case 'ACADEMIC_DELAY':
      return questionsAcademic as PathwayQuestions
    default:
      return questionsUnsafe as PathwayQuestions
  }
}

/**
 * Merge all pathway questions into a single comprehensive question set.
 * - Common sections (same id) are merged, keeping unique questions
 * - Pathway-specific sections are included with sourcePathway marker
 * - Questions are tagged with sourcePathway for filtering/display
 */
export function getAllQuestions(): PathwayQuestions {
  const allPathways = [
    { data: questionsUnsafe as PathwayQuestions, id: 'UNSAFE_ENGAGEMENT' },
    { data: questionsEbsa as PathwayQuestions, id: 'EBSA_ASD_MISMATCH' },
    { data: questionsAcademic as PathwayQuestions, id: 'ACADEMIC_DELAY' },
  ]

  // Track sections by id
  const sectionMap = new Map<string, QuestionSection>()
  const questionsSeen = new Set<string>()

  // Common sections that should be merged (not duplicated)
  const commonSectionIds = ['strengths_goals']

  for (const { data: pathway, id: pathwayId } of allPathways) {
    for (const section of pathway.sections) {
      const isCommon = commonSectionIds.includes(section.id)
      const sectionKey = isCommon ? section.id : `${section.id}_${pathwayId}`

      if (!sectionMap.has(sectionKey)) {
        sectionMap.set(sectionKey, {
          id: isCommon ? section.id : sectionKey,
          title: section.title,
          description: section.description,
          questions: [],
          sourcePathway: isCommon ? undefined : pathwayId,
        })
      }

      const mergedSection = sectionMap.get(sectionKey)!

      for (const question of section.questions) {
        // Skip if we've already added this question (by id)
        const questionKey = isCommon ? question.id : `${question.id}`
        if (questionsSeen.has(questionKey) && isCommon) {
          continue
        }
        questionsSeen.add(questionKey)

        mergedSection.questions.push({
          ...question,
          sourcePathway: isCommon ? undefined : pathwayId,
        })
      }
    }
  }

  // Sort sections: common first, then by pathway
  const sortedSections = Array.from(sectionMap.values()).sort((a, b) => {
    // Common sections (no sourcePathway) come first
    if (!a.sourcePathway && b.sourcePathway) return -1
    if (a.sourcePathway && !b.sourcePathway) return 1
    // Then sort by pathway
    if (a.sourcePathway && b.sourcePathway) {
      return a.sourcePathway.localeCompare(b.sourcePathway)
    }
    return 0
  })

  return {
    version: 2,
    pathway: 'ALL',
    title: 'Comprehensive Consultation Questions',
    sections: sortedSections,
  }
}
