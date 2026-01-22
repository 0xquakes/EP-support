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
  options?: QuestionOption[]
  conditional?: { field: string; value: string }
}

export interface QuestionSection {
  id: string
  title: string
  questions: Question[]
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
