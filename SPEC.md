# While You Wait: EP Pack - Specification

## Overview: What we're building

### Product name (working)
**While You Wait: EP Pack**

### What it does
A 15–25 minute guided consultation that a teacher or SENCO can run while waiting for EP input. It produces:

- **Teacher 1-pager** (what to do this week; scripts; early signs; 3 actions max)
- **Parent summary** (strengths-led; plain English; one home action)
- **EP-ready evidence pack** (structured: hypotheses, what was tried + dose/fidelity, response to scaffolding, 2-week measures + trend, key questions for EP)

### What it is not
- Not a diagnostic tool
- Not an EHCP system
- Not a safeguarding system
- Not a replacement for statutory EP advice

### Target pathways (v1)
1. **Unsafe behaviours / can't engage due to SEMH presentation** (often unmet SEND elsewhere)
2. **EBSA/EBSNA with likely ASD-related mismatch factors** (no diagnosis language)
3. **Academic progress ≥2 years behind** (bottleneck finding + response-to-scaffolding scripts)

### Primary value in the UK school climate
- Gives schools something safe and coherent to do immediately.
- Creates high-quality, consistent evidence for APDR and later EP input.
- Reduces SENCO workload via standardised outputs.

---

## Tech Stack

- **Next.js (App Router) + TypeScript**
- **Postgres + Prisma ORM**
- **Auth**: NextAuth (email) or Clerk
- **PDF export**: Playwright (print to PDF) or Puppeteer
- **UI**: Tailwind + shadcn/ui
- **LLM**: configurable (Claude/OpenAI/etc) via a server-side `llm.ts` adapter
- **Deployment**: Docker Compose for local; later any host

---

## Core Design Rules (Guardrails)

1. **No diagnoses.** Don't output "autism/ADHD" as statements. Use "possible contributing factors" language.
2. **Safety triage first.** If risk flags are raised, the tool stops planning and outputs immediate escalation guidance (DSL pathway).
3. **Max 3 actions** for the plan.
4. **Max 2 hypotheses** selected.
5. **Max 2 measures + 1 fidelity tick.**
6. **LLM only:**
   - reformats into templates
   - summarises structured inputs
   - generates "missing info" checklist
   - **never** introduces new strategies outside the library

---

## Data Model (Prisma Schema Blueprint)

### Users & Roles

**User**
- id, email, name, role (TEACHER | SENCO | ADMIN), schoolId, createdAt

**School**
- id, name, localAuthority (optional), createdAt

### Case Records

**Case**
- id, schoolId
- pupilRef (string; no need for legal name), yearGroup, keyAdults (text)
- pathway (UNSAFE_ENGAGEMENT | EBSA_ASD_MISMATCH | ACADEMIC_DELAY)
- createdBy, createdAt, updatedAt
- status (IN_PROGRESS | ACTIVE_PLAN | CLOSED)

### Safety Triage

**SafetyTriage**
- id, caseId
- immediateRisk (bool)
- weaponsOrSeriousHarm (bool)
- missingEpisodes (bool)
- safeguardingConcern (bool)
- notes (text)
- outcome (STOP_ESCALATE | CONTINUE)
- createdAt

### Consultation Responses (Structured)

**Consultation**
- id, caseId
- strengths (text)
- twoWeekGoal (text)
- presentingConcern (text)
- contextTriggers (json)
- earlySigns (text)
- adultResponses (text)
- whatHelps (text)
- whenOk (text)
- whatTriedAlready (text)
- unmetNeedChecks (json)
- pathwaySpecific (json)
- createdAt, updatedAt

### Hypotheses

**HypothesisSelection**
- id, caseId
- hypotheses (string[])
- rationale (text)
- createdAt

### Plan and Selected Strategies

**Plan**
- id, caseId
- reviewDate (date)
- actions (json) // array of Action objects (max 3)
- createdAt, updatedAt

**Action object:**
```json
{
  "strategyId": "STRAT_001",
  "who": "Class teacher",
  "when": "Start of lesson",
  "frequency": "Daily",
  "script": "…",
  "dose": "5 mins",
  "pitfalls": ["…"],
  "linkedMeasureIds": ["MEAS_ENGAGEMENT"]
}
```

### Measures

**MeasurePlan**
- id, caseId
- measureIds (string[]) // max 2
- fidelityMeasureId (string) // always present
- schedule (json)
- createdAt

**MeasureEntry**
- id, caseId
- measureId
- valueNumber (float, nullable)
- valueText (string, nullable)
- occurredAt (datetime)
- createdBy

### Exports + Audit

**Export**
- id, caseId
- type (TEACHER_ONEPAGER | PARENT_SUMMARY | EP_PACK)
- html (text)
- pdfPath (string)
- createdBy, createdAt

**AuditLog**
- id, caseId, userId
- action (CREATE_CASE | EDIT_CONSULT | GENERATE_EXPORT | etc.)
- details (json)
- createdAt

---

## Hypothesis List (Fixed Enums)

```typescript
export const HYPOTHESES = [
  { id: "DEMAND_EXCEEDS_SKILL", label: "Demand exceeds current skills (literacy/language/processing)" },
  { id: "THREAT_AVOIDANCE", label: "Threat/anxiety loop (avoidance reinforced by relief)" },
  { id: "SENSORY_OVERLOAD", label: "Sensory / transition overload" },
  { id: "SOCIAL_MISMATCH", label: "Social misunderstanding / context mismatch" },
  { id: "EXEC_FUNCTION_INITIATION", label: "Executive function / initiation / planning" },
  { id: "INSTRUCTIONAL_MISMATCH", label: "Instruction not accessible (language/working memory)" },
  { id: "STRESS_CONTEXT", label: "Stress/context factors affecting regulation (non-specific)" }
] as const;
```

**Rules:**
- max 2 hypotheses
- each strategy has tags linking to hypotheses + pathways

---

## Question Trees (Pathway-Specific)

Store as JSON in `/data/questions_*.json`. Each question has:
- id
- prompt
- type (textarea, multiselect, radio, checkbox, scale)
- required
- helpText
- conditional display rules

### Common Block: Safety Triage (Always Shown)

**STOP** if any high-risk flagged; output escalation pack.

Questions:
- serious harm risk?
- weapons/credible threat?
- missing episodes?
- safeguarding concern needing DSL now?

### Pathway 1: Unsafe Behaviours / Non-engagement (SEMH Presentation)

Required prompts:
- earlySigns (first sign)
- demandContext (what demand present)
- adultResponseChain (what happened next)
- whatHelpsReturn (what helps)
- whenOkContexts (when they're ok)

"Unmet need checks" quick tick list:
- instructions independence
- literacy load
- language load
- processing speed
- sensory/transition
- peer/social friction

### Pathway 2: EBSA/EBSNA + Mismatch Factors

Prompts:
- hardestPartOfDay
- predictedThreat (what pupil expects)
- safetyBehaviours (avoidance patterns)
- sensoryHotspots
- uncertaintyHotspots
- trustedAdult + safe base feasibility
- home-school comms channel preference

### Pathway 3: Academic Delay ≥2 Years

Prompts:
- whereGapShows (reading/writing/maths/comprehension)
- errorPattern notes
- responseToScaffolding (dynamic check results)
- independence level
- attendance/stability context
- intervention history (what tried, dose)

---

## Dynamic "Response to Scaffolding" Scripts (v1)

Teacher-run mini scripts with structured fields that become evidence.

### Reading (10–12 mins)
- **baseline**: 1 minute read → note error type distribution (guessing, decoding, omissions)
- **teach**: one focused prompt (e.g., chunking/phoneme blend) for 3 mins
- **retest**: 30s read same/parallel text
- **record**: change in accuracy/fluency + what helped

### Maths (10–12 mins)
- **baseline**: 5 items concept
- **teach**: worked example + one prompt
- **retest**: 5 parallel items
- **record**: strategy shift? error reduction?

### Writing (10–12 mins)
- **baseline**: 3 sentences
- **teach**: sentence frame/combining
- **retest**: 3 sentences
- **record**: complexity + accuracy shift?

UI collects: baseline score, retest score, what scaffold used, observed change.

---

## Plan Builder Rules

Plan must include:
- **3 actions max**
- each action:
  - "who / when / frequency / dose"
  - script (auto from strategy template + editable)
  - linked measure(s)

Include auto-generated review decision rules:
- If measure improves & distress not → adjust supports (pathway-specific)
- If no improvement & fidelity low → fix delivery first
- If no improvement & fidelity high → revisit hypothesis / change strategy

Keep these in deterministic code, not LLM.

---

## Export Templates (HTML → PDF)

### TeacherOnePager.tsx
- strengths
- early signs
- adult script
- plan actions table
- what to record + how
- review date
- escalation note (if relevant)

### ParentSummary.tsx
- strengths-led intro
- what school is trying (no jargon)
- how family can help (one action)
- review date
- who to contact

### EPPack.tsx
Structured sections:
- context + presenting concern
- strengths
- hypotheses selected + rationale
- what has been tried (including dose/fidelity)
- response to scaffolding (dynamic check)
- 2-week measures summary + simple sparkline/trend
- key questions for EP / next steps

---

## LLM Usage: Prompts + Constraints

### Provider Interface (`src/server/llm.ts`)

```typescript
export interface LLM {
  generate(input: { system: string; prompt: string; json?: boolean }): Promise<string>;
}
```

### Golden Rule
LLM only writes from structured inputs and the strategy library you provide.

### Prompt 1: Rewrite Structured Inputs into Professional Narrative

**System:**
```
You are assisting with drafting a school support document.
Rules:
- Do NOT diagnose or label conditions (no "autism", "ADHD", "ODD", etc.).
- Do NOT invent interventions. Use ONLY the provided strategies by name.
- Do NOT include medical advice.
- Use UK school-appropriate language.
- If information is missing, add a "Missing information" bullet list instead of guessing.
Return JSON with keys: { "teacherOnePager": "...", "parentSummary": "...", "epPack": "..." }
```

**User prompt template:**
```
Use the following structured case data to draft three outputs.
You must only use these selected strategies:
{{SELECTED_STRATEGY_NAMES_AND_DETAILS}}

Case data (truth source):
{{CASE_JSON}}

Write:
1) TeacherOnePager: concise, actionable, max 350 words.
2) ParentSummary: warm, plain English, max 250 words.
3) EPPack: structured professional narrative, max 700 words.

If any section lacks data, add "Missing information:" bullets.
```

### Prompt 2: Missing Info Checker

**System:**
```
You are checking completeness of a school support plan.
Do not add new facts. Return JSON array of missing elements with reasons.
```

**User prompt:**
```
Given this case JSON, check for missing elements needed for a high-quality APDR/evidence pack:
- baseline
- measurable goal
- dose/frequency
- fidelity tracking
- review date
- response to scaffolding (if academic pathway)
Return JSON like:
[{ "item":"baseline data", "why":"..." }, ...]
Case: {{CASE_JSON}}
```

### Safety Language Enforcement

Implement a server-side "forbidden terms" scan on LLM output:
- if it contains diagnosis assertions like "has autism/ADHD", block and regenerate with a stronger system message.

---

## UI Pages (Routes)

- `/cases` - list + filter by pathway/status
- `/cases/new` - create case
- `/cases/[id]/triage`
- `/cases/[id]/consult`
- `/cases/[id]/hypotheses`
- `/cases/[id]/plan`
- `/cases/[id]/measures`
- `/cases/[id]/export`
- `/cases/[id]/entries` - measure entries quick add

**Teacher UX priority:**
- mobile-friendly
- minimal typing
- lots of pickers + templates

---

## Seed Content for v1 (Minimum)

- 12 strategies for Pathway 1 (unsafe/engagement)
- 10 strategies for EBSA pathway
- 10 strategies for academic delay
- 8 measures + fidelity tick
- 3 dynamic checks (reading, maths, writing)

---

## Repo Structure

```
/ (repo)
  SPEC.md
  /data
    strategies.json
    measures.json
    dynamic_checks.json
    questions_unsafe.json
    questions_ebsa.json
    questions_academic.json
  /prisma
    schema.prisma
    seed.ts
  /src
    /app
      /cases
      /api
    /components
    /server
      llm.ts
      exports.ts
      safety.ts
    /templates
      TeacherOnePager.tsx
      ParentSummary.tsx
      EPPack.tsx
```

---

## Safety Triage Behaviour (Deterministic)

If `SafetyTriage.outcome = STOP_ESCALATE`:
- disable plan builder
- export a **Safety Escalation Sheet**:
  - "Follow school safeguarding policy; contact DSL"
  - "Immediate actions: reduce audience; summon support; ensure supervision; log"
  - "Document facts; do not speculate"
- **No clinical/medical advice.**

---

## Acceptance Criteria (Definition of Done for v1)

1. A teacher can create a case and reach exports in ≤25 mins with minimal friction.
2. Plans enforce: ≤3 actions, ≤2 hypotheses, ≤2 measures + fidelity.
3. Exports generate PDFs reliably.
4. LLM outputs never diagnose or invent interventions.
5. Audit log records key actions.
6. Seed strategy library exists and is used by plan builder.
7. Measures can be entered and displayed as a simple trend.
