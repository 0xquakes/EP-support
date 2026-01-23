# While You Wait: EP Pack

A guided consultation tool for teachers and SENCOs to use while waiting for Educational Psychologist input. Creates structured evidence packs and actionable plans for pupils with SEND-related presentations.

## What This App Does

- **Guided intake** - Describe behaviors you're seeing, and the app suggests the most likely pathway and hypotheses
- **Wizard-style consultation** - One question at a time with progress tracking and smart question skipping
- **Smart recommendations** - Auto-suggests hypotheses, strategies, and measures based on your intake
- **Three pathways**: Unsafe behaviours/SEMH, EBSA with mismatch factors, Academic delay
- **Generates three outputs**:
  - Teacher 1-pager (what to do this week)
  - Parent summary (strengths-led, plain English)
  - EP-ready evidence pack (structured for professional handover)

---

## Quick Start (One Command)

### Prerequisites

Before you begin, install these two things:

1. **Node.js** (v18 or higher)
   - Download from: https://nodejs.org/
   - Choose the "LTS" version
   - Run the installer, accept all defaults

2. **Docker Desktop**
   - Download from: https://docker.com/products/docker-desktop/
   - Install and **start Docker Desktop**
   - Wait until it says "Docker Desktop is running"

### Setup & Run

```bash
# Clone the repo and enter the directory
cd ep-pack

# Copy the example environment file
cp .env.example .env

# Run the one-command setup (installs everything, starts DB, seeds data, runs app)
npm run dev:setup
```

That's it! The app will open at **http://localhost:3000**

---

## Demo Login Credentials

After setup, you can log in with any of these demo accounts:

| Role    | Email              | Password   |
|---------|--------------------|------------|
| Admin   | admin@demo.com     | admin123   |
| SENCO   | senco@demo.com     | senco123   |
| Teacher | demo@example.com   | demo123    |

**To log in:**
1. Open http://localhost:3000
2. Click "Sign In"
3. Enter email and password from the table above

---

## Where Are Exports Saved?

When you generate exports (Teacher 1-pager, Parent Summary, EP Pack), they are saved in two places:

| Location | Contents |
|----------|----------|
| **Database** | HTML content of each export |
| **`/exports/` folder** | PDF files (e.g., `teacher_onepager_abc123_1234567890.pdf`) |

To view your exports:
- In the app: Go to a case → "Exports" tab → click any export to view/download
- On disk: Check the `/exports/` folder in the project root

---

## Daily Usage

### Starting the app (after first setup)

```bash
# Start the database
npm run db:up

# Start the app
npm run dev
```

Then open http://localhost:3000

### Stopping the app

1. Press `Ctrl + C` in the terminal to stop the dev server
2. (Optional) Stop the database: `npm run db:down`

---

## All Available Commands

| Command | What It Does |
|---------|--------------|
| `npm run dev:setup` | **One-command setup** - installs deps, starts DB, migrates, seeds, runs app |
| `npm run dev` | Start the development server |
| `npm run db:up` | Start the PostgreSQL database |
| `npm run db:down` | Stop the PostgreSQL database |
| `npm run db:migrate` | Apply database schema changes |
| `npm run db:seed` | Seed demo data and content |
| `npm run db:studio` | Open Prisma Studio (database GUI) |
| `npm run db:reset` | **Destructive!** Reset database and re-seed |
| `npm run db:generate` | Regenerate Prisma client |

---

## Troubleshooting

### "Cannot connect to database" or "ECONNREFUSED"

**Cause:** Docker isn't running or the database container isn't started.

**Fix:**
```bash
# 1. Make sure Docker Desktop is running (check your system tray/menu bar)
# 2. Start the database
npm run db:up
# 3. Wait 5 seconds, then try again
```

### "Database schema missing" or "relation does not exist"

**Cause:** Database migrations haven't been run.

**Fix:**
```bash
npm run db:migrate
npm run db:seed
```

### "Command not found: npm"

**Cause:** Node.js isn't installed.

**Fix:** Download and install Node.js from https://nodejs.org/

### "Port 3000 already in use"

**Cause:** Another app is using port 3000.

**Fix:**
```bash
# Use a different port
npm run dev -- -p 3001
# Then open http://localhost:3001
```

### PDF exports not working / "Playwright" error

**Cause:** Playwright browsers aren't installed.

**Fix:**
```bash
npx playwright install chromium
```

### Database is corrupted / want to start fresh

**Fix:**
```bash
npm run db:down
docker volume rm ep-pack_postgres_data
npm run db:up
npm run db:migrate
npm run db:seed
```

### "Prisma client" errors

**Fix:**
```bash
npm run db:generate
```

---

## Tech Stack

- **Next.js 16** (App Router) + TypeScript
- **Tailwind CSS** for styling
- **Prisma 7** ORM + PostgreSQL (Docker)
- **Playwright** for PDF generation
- **NextAuth.js** for authentication

---

## User Flow

The app guides users through a structured process:

```
1. INTAKE (new!)
   └─ Behavior checklist with 47 observable symptoms
   └─ Optional free-text description
   └─ App computes suggested pathway + hypothesis confidence
   └─ User reviews and confirms
       ↓
2. TRIAGE
   └─ Safety check (4 risk questions)
       ↓
3. CONSULTATION (wizard-style)
   └─ One question at a time
   └─ Smart ordering based on intake
   └─ Skips irrelevant questions
   └─ Real-time confidence updating
       ↓
4. HYPOTHESES
   └─ Shows ranked hypotheses with % confidence
   └─ Pre-selects top 2 with auto-generated rationale
   └─ User confirms/adjusts
       ↓
5. PLAN
   └─ "Recommended for you" strategies based on hypotheses
   └─ Pre-fills who/when/frequency/dose
   └─ User confirms/adjusts
       ↓
6. MEASURES
   └─ Auto-suggests based on selected strategies
   └─ Pre-selects recommended measures
       ↓
7. EXPORT
   └─ Generate Teacher 1-pager, Parent Summary, EP Pack
```

---

## Project Structure

```
ep-pack/
├── data/                    # JSON data files
│   ├── symptoms.json        # 47 observable behaviors with hypothesis weights
│   ├── strategies.json      # 39 curated intervention strategies
│   ├── measures.json        # 8 progress measures
│   ├── dynamic_checks.json  # Test-teach-retest scripts
│   └── questions_*.json     # Pathway-specific questions
├── exports/                 # Generated PDF exports (created at runtime)
├── prisma/
│   ├── schema.prisma        # Database schema
│   └── seed.ts              # Seed script
├── scripts/
│   └── setup.js             # One-command setup script
├── src/
│   ├── app/                 # Next.js pages and API routes
│   │   ├── cases/intake/    # New guided intake page
│   │   └── api/intake/      # Inference API endpoint
│   ├── components/          # React components
│   ├── lib/                 # Utilities and auth
│   │   ├── inference.ts     # Hypothesis/pathway scoring engine
│   │   └── wizard.ts        # Consultation state machine
│   ├── server/              # Server-side logic (exports, LLM)
│   └── templates/           # Export templates
├── .env.example             # Environment template
├── docker-compose.yml       # PostgreSQL container config
└── README.md                # This file
```

---

## AI-Generated Text (Optional)

The app can use Claude to generate contextual, readable text for exports. Without an API key, it falls back to deterministic structured text.

### Adding an Anthropic API Key

1. Go to https://console.anthropic.com/settings/keys
2. Create a new API key
3. Add it to your `.env` file:

```bash
ANTHROPIC_API_KEY="sk-ant-api03-..."
```

4. Restart the dev server

### What the LLM Does

- **Teacher One-Pager**: Generates a contextual summary explaining "why these strategies"
- **Parent Summary**: Writes a warm, accessible letter section
- **EP Pack**: Produces a professional executive summary for referral

### Safety Guardrails

| Check | What It Does |
|-------|--------------|
| Diagnosis blocking | Rejects outputs containing "has autism", "is ADHD", etc. |
| Strategy validation | Rejects outputs mentioning strategies not in the case |
| Auto-regeneration | If a check fails, regenerates with stronger safety prompt |
| Deterministic fallback | If LLM unavailable, uses structured field-based text |

### Works Without an API Key

The app works fully without an API key. Exports use deterministic text based on structured case data.

---

## Symptom-Based Inference

The app uses a rules-based inference engine to suggest pathways and hypotheses:

- **47 observable behaviors** organized by category (academic, behavioral, emotional, social, sensory, attendance, executive function)
- **Weighted links** - Each symptom has weighted connections to hypotheses (0-1 scale)
- **Pathway boosts** - Symptoms boost pathway confidence scores
- **Evidence trails** - System tracks which symptoms support each hypothesis
- **Optional LLM** - Free-text descriptions can be interpreted by Claude for additional insights

---

## Key Guardrails

This app follows strict rules:

1. **No diagnoses** - Never outputs "autism/ADHD" as statements
2. **Safety first** - Risk flags stop planning and trigger escalation guidance
3. **Max 3 actions** in any plan
4. **Max 2 hypotheses** selected
5. **Max 2 measures + 1 fidelity tick**
6. **LLM only reformats** - Never invents interventions outside the curated library
7. **Pre-selection not prescription** - Recommendations are pre-selected but user confirms

---

## User Roles

| Role | Permissions |
|------|-------------|
| **TEACHER** | Create and manage cases for their pupils |
| **SENCO** | View all cases in their school |
| **ADMIN** | Full access to all features and settings |

---

## Health Check

To verify the app is working correctly:

```bash
curl http://localhost:3000/api/health
```

Expected response when healthy:
```json
{"status":"healthy","database":{"connected":true}}
```

If you see an error, follow the hint provided in the response.
