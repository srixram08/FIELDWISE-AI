# FIELDWISE AI

**Voice. Vision. Verification. Evidence.**

FIELDWISE AI is a voice-first, multimodal field-task verification copilot designed for **EY Techathon 7.0 – AI for Every Worker**. It guides frontline technicians through structured visual inspection checklists, captures spoken (including code-mixed) observations and photographs/documents, detects missing or conflicting evidence, applies deterministic verification rules, and generates expert-review-ready **Task Completion Quality Dossiers**.

> **Important Scope & Safety Boundary**  
> FIELDWISE AI is an **evidence collection and checklist verification assistant** using a fictional demonstration task pack (`FW-INS-001`). It is **not** an engineering certification platform and never declares industrial equipment safe, compliant, defect-free, or certified.

---

## Core Features

- **Guided Field Task Workspace** — Step-by-step conversational inspection flow tied to approved task packs, supporting voice recording, file/camera uploads, and multilingual/code-mixed observation transcripts (`en-US`, `ta-IN`, `hi-IN`, Tanglish, Hinglish).
- **Active Evidence Challenge Engine** — Rejects blurry, incomplete, or unsupported claims instead of silently accepting them; replaced evidence stays preserved in an immutable audit trail.
- **Cross-Modal Contradiction Detection** — Compares spoken worker statements against visual/document evidence (e.g., an unconfirmed indicator lamp vs. a verbal “all lights OK” report) and flags unresolved conflicts.
- **Deterministic Verification Engine** — Separates rule evaluation (`src/shared/verificationEngine.ts`) from generative AI extraction. Workflow statuses are strictly: `INCOMPLETE`, `AWAITING_EVIDENCE`, `READY_FOR_EXPERT_REVIEW`, and `REVIEW_REQUIRED`.
- **Interactive 3D Equipment Digital Twin** — Procedural Three.js PBR control panel (`FW-402A`) with powder-coated steel textures, concrete bay stage, hazard floor markings, stainless piano hinge, brass padlocks, live animated HMI display, analog ammeter, 22mm pilot lights, armored cables, junction box `JB-A1`, camera presets (`Overview`, `R01`, `R02`, `R03`), **Explode / Assemble** layer view, and a swinging **Open Door** interior inspection revealing copper busbars, breakers, orange wire ducts, wiring harness, and PLC rack.
- **Evidence Dependency Graph** — Interactive React Flow graph visualizing how checklist requirements, evidence artifacts, challenges, and contradictions connect.
- **PDF Quality Dossiers** — Generates downloadable, expert-review-ready PDF dossiers via `jsPDF` including executive narrative, checklist evaluations, and evidence history.
- **Expert Review Workspace & Task Pack Management** — Dedicated queue for reviewers to inspect flagged tasks and manage versioned demonstration task packs.
- **Executable Demo Lab** — Built-in 5-scenario stress-test center covering noisy speech, blur retakes, missing evidence, cross-modal conflicts, and refusal guardrails.
- **Analytics & Command Center** — Operational metrics and charts built with `recharts`, backed by application state and Cloud Firestore persistence.

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 19, TypeScript, Vite 8, Tailwind CSS v4, React Router v7, Lucide React |
| **3D Visualization** | Three.js (procedural PBR textures, `RoomEnvironment`, `RectAreaLight`, `OrbitControls`) |
| **Graphs & Charts** | `@xyflow/react` (Evidence Dependency Graph), `recharts` (Analytics) |
| **Documents** | `jspdf` (client-side PDF dossier generation) |
| **Backend** | Express 4 + `tsx` (serves `/api/*` and mounts Vite middleware in dev) |
| **AI Services** | `@google/genai` server-side proxy with Zod schema validation |
| **Auth & Storage** | Firebase Authentication & Cloud Firestore (plus local Demo Mode) |

---

## Project Structure

```text
├── server.ts                        # Express server + API routes + Vite dev middleware
├── server/
│   ├── aiClient.ts                  # Server-side Gemini client wrapper & error formatting
│   ├── speechService.ts             # Audio transcription & code-mixed transcript interpretation
│   ├── visionService.ts             # Multimodal image & PDF evidence analysis
│   └── challengeService.ts          # Contradiction comparison, dossier narrative, guarded copilot
├── src/
│   ├── App.tsx                      # App router and auth/demo WorkspaceGate
│   ├── index.css                    # Tailwind CSS import, Roboto typography, utility animations
│   ├── components/
│   │   ├── AppShell.tsx             # Sidebar & responsive workspace chrome
│   │   ├── ErrorBoundary.tsx        # React error boundary
│   │   ├── InspectionPanel3D.tsx    # Interactive Three.js FW-402A industrial cabinet twin
│   │   ├── panel3dTextures.ts       # Procedural PBR CanvasTexture generators
│   │   ├── SafeImage.tsx            # Safe image rendering with fallback
│   │   └── StatusIndicator.tsx      # Consistent workflow status badges
│   ├── context/AppContext.tsx       # Auth, demo mode, tasks, evidence & Firestore sync
│   ├── lib/
│   │   ├── apiClient.ts             # Typed frontend wrapper for /api/* routes
│   │   ├── firebase.ts              # Firebase SDK initialization
│   │   └── pdfGenerator.ts          # jsPDF Quality Dossier builder
│   ├── pages/                       # 14 application views (Landing, Login, Dashboard, etc.)
│   └── shared/
│       ├── types.ts                 # Shared TypeScript interfaces & graph types
│       ├── verificationEngine.ts    # Deterministic checklist evaluation logic
│       └── demoData.ts              # Fictional task pack FW-INS-001 & demo scenarios
├── firestore.rules                  # Firestore security rules
├── firebase-blueprint.json          # Firestore schema blueprint
├── metadata.json                    # App metadata & permissions
└── package.json
```

---

## Application Routes

- `/` — Landing page with interactive 3D digital twin & overview
- `/login` — Sign in or enter Demo Mode (Worker / Reviewer roles)
- `/dashboard` — Command Center KPIs, timeline & quick-start inspection
- `/tasks` — Assigned field tasks directory
- `/tasks/:id` — Guided Field Task Workspace (with toggleable 3D Equipment View)
- `/evidence` — Evidence repository & immutable retake history
- `/evidence-graph/:taskId` — Interactive Evidence Dependency Graph
- `/dossiers` — Generated Quality Dossiers list
- `/dossiers/:id` — Dossier detail view & PDF export
- `/review` — Expert Review Workspace for escalated tasks
- `/task-packs` — Task Pack viewer (`FW-INS-001`)
- `/analytics` — Verification & quality analytics
- `/demo-lab` — 5-scenario executable stress-test lab
- `/settings` — Profile, language & workspace preferences

---

## API Endpoints

All AI calls run through the Express backend proxy (`server.ts`) with Zod request validation:

| Method & Path | Purpose |
| --- | --- |
| `GET /api/health` | Health check and AI service configuration status |
| `POST /api/speech/transcribe` | Transcribe uploaded base64 audio recording |
| `POST /api/speech/interpret` | Structure code-mixed speech transcripts into checklist observations |
| `POST /api/vision/analyze` | Analyze uploaded inspection photos or PDF documents |
| `POST /api/challenge/compare` | Compare worker statements against visual/document evidence for conflicts |
| `POST /api/dossier/narrative` | Generate executive summary text for a Quality Dossier |
| `POST /api/assistant/respond` | Guarded copilot response within safety & task boundaries |

When Gemini API credentials are unavailable in local demonstration mode, endpoints that support fallback explicitly return `processingMode: "SIMULATED_LOCAL"` or `mode: "DETERMINISTIC_TEMPLATE"` so simulated output is never disguised as live AI analysis.

---

## Environment Variables

Configure environment variables in `.env` (see `.env.example`):

```env
GEMINI_API_KEY="YOUR_GEMINI_API_KEY"
APP_URL="http://localhost:3000"
```

- `GEMINI_API_KEY` is read strictly on the server (`server/aiClient.ts`) and never exposed to the browser.
- Firebase client configuration is stored in `firebase-applet-config.json`.

---

## Scripts & Local Development

Install dependencies:

```bash
npm install
```

Run the development server (Express API + Vite middleware on port `3000`):

```bash
npm run dev
```

Type-check the codebase:

```bash
npm run lint
```

Build the production frontend bundle:

```bash
npm run build
```

Start the server in production mode (after building):

```bash
NODE_ENV=production npm start
```

---

## License

Built for **EY Techathon 7.0 – AI for Every Worker**. Uses fictional demonstration data (`FW-INS-001` / Panel `FW-402A`).
