export const HYPOTHESES = [
  { id: "DEMAND_EXCEEDS_SKILL", label: "The task feels too hard right now" },
  { id: "THREAT_AVOIDANCE", label: "Something feels unsafe or overwhelming" },
  { id: "SENSORY_OVERLOAD", label: "The environment is too much to process" },
  { id: "SOCIAL_MISMATCH", label: "Social situations are confusing or unpredictable" },
  { id: "EXEC_FUNCTION_INITIATION", label: "Getting started or staying organised is hard" },
  { id: "INSTRUCTIONAL_MISMATCH", label: "Instructions aren't landing in a way that works" },
  { id: "STRESS_CONTEXT", label: "Outside factors are affecting how they cope" }
] as const;

export const PATHWAYS = [
  { id: "UNSAFE_ENGAGEMENT", label: "Unsafe behaviours / Non-engagement", description: "SEMH presentation, often with unmet SEND" },
  { id: "EBSA_ASD_MISMATCH", label: "EBSA with mismatch factors", description: "Emotionally-based school avoidance" },
  { id: "ACADEMIC_DELAY", label: "Academic delay (≥2 years)", description: "Significant academic gaps" }
] as const;

export const CASE_STATUSES = [
  { id: "IN_PROGRESS", label: "In Progress", color: "bg-yellow-100 text-yellow-800" },
  { id: "ACTIVE_PLAN", label: "Active Plan", color: "bg-green-100 text-green-800" },
  { id: "CLOSED", label: "Closed", color: "bg-gray-100 text-gray-800" }
] as const;

export const YEAR_GROUPS = [
  "Reception", "Year 1", "Year 2", "Year 3", "Year 4",
  "Year 5", "Year 6", "Year 7", "Year 8", "Year 9",
  "Year 10", "Year 11", "Year 12", "Year 13"
];

export const WORKFLOW_STEPS = [
  { id: "triage", label: "Safety Check", path: "triage" },
  { id: "consult", label: "Understanding", path: "consult" },
  { id: "hypotheses", label: "What Might Help", path: "hypotheses" },
  { id: "plan", label: "Support Plan", path: "plan" },
  { id: "measures", label: "Tracking Progress", path: "measures" },
  { id: "export", label: "Share", path: "export" }
] as const;

// Observation categories for intake
export const SYMPTOM_CATEGORIES = [
  { id: "academic", label: "Learning & Classwork" },
  { id: "behavioral", label: "Responses & Reactions" },
  { id: "emotional", label: "Feelings & Wellbeing" },
  { id: "social", label: "Friendships & Social Times" },
  { id: "sensory", label: "Environment & Sensory" },
  { id: "attendance", label: "Attendance & Transitions" },
  { id: "executive", label: "Organisation & Getting Started" }
] as const;
