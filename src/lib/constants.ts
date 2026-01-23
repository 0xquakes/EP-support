export const HYPOTHESES = [
  { id: "DEMAND_EXCEEDS_SKILL", label: "Demand exceeds current skills (literacy/language/processing)" },
  { id: "THREAT_AVOIDANCE", label: "Threat/anxiety loop (avoidance reinforced by relief)" },
  { id: "SENSORY_OVERLOAD", label: "Sensory / transition overload" },
  { id: "SOCIAL_MISMATCH", label: "Social misunderstanding / context mismatch" },
  { id: "EXEC_FUNCTION_INITIATION", label: "Executive function / initiation / planning" },
  { id: "INSTRUCTIONAL_MISMATCH", label: "Instruction not accessible (language/working memory)" },
  { id: "STRESS_CONTEXT", label: "Stress/context factors affecting regulation (non-specific)" }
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
  { id: "triage", label: "Safety Triage", path: "triage" },
  { id: "consult", label: "Consultation", path: "consult" },
  { id: "hypotheses", label: "Hypotheses", path: "hypotheses" },
  { id: "plan", label: "Plan", path: "plan" },
  { id: "measures", label: "Measures", path: "measures" },
  { id: "export", label: "Export", path: "export" }
] as const;

// Symptom categories for intake
export const SYMPTOM_CATEGORIES = [
  { id: "academic", label: "Academic / Learning" },
  { id: "behavioral", label: "Behavioral" },
  { id: "emotional", label: "Emotional / Anxiety" },
  { id: "social", label: "Social" },
  { id: "sensory", label: "Sensory / Regulation" },
  { id: "attendance", label: "Attendance" },
  { id: "executive", label: "Organisation / Executive Function" }
] as const;
