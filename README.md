# FIELDWISE AI

**Voice. Vision. Verification. Evidence.**

![React](https://img.shields.io/badge/React-19.0.1-14181D?style=flat-square&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-7.0.2-14181D?style=flat-square&logo=typescript&logoColor=3178C6)
![Vite](https://img.shields.io/badge/Vite-8.3.0-14181D?style=flat-square&logo=vite&logoColor=646CFF)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4.3.3-14181D?style=flat-square&logo=tailwindcss&logoColor=06B6D4)
![Express](https://img.shields.io/badge/Express-4.21.2-14181D?style=flat-square&logo=express&logoColor=FFFFFF)
![Google Gemini](https://img.shields.io/badge/Google_Gemini-%40google%2Fgenai-EA580C?style=flat-square)
![Firebase](https://img.shields.io/badge/Firebase-13.5.1-14181D?style=flat-square&logo=firebase&logoColor=FFCA28)
![Three.js](https://img.shields.io/badge/Three.js-0.188.0-14181D?style=flat-square&logo=three.js&logoColor=FFFFFF)

FIELDWISE AI is a voice-first, multimodal field-task verification copilot built for **EY Techathon 7.0 — AI for Every Worker**. It guides frontline workers through structured visual inspection checklists, captures spoken observations (including code-mixed speech) alongside photographs and PDF documents, evaluates evidence quality against checklist rules, flags missing or conflicting items, and compiles an expert-review-ready **Task Completion Quality Dossier**.

> **Scope Notice:** FIELDWISE AI assists with evidence collection and checklist verification using fictional demonstration task packs (`FW-INS-001` and `FW-INS-002`). It is **not** an engineering certification system and never declares equipment safe, compliant, defect-free, or approved for operation.

---

## Table of Contents

- [Project Overview](#project-overview)
- [Core Innovation and USP](#core-innovation-and-usp)
- [System Architecture](#system-architecture)
- [Application Modules](#application-modules)
- [End-to-End Workflow](#end-to-end-workflow)
- [Evidence and Verification Statuses](#evidence-and-verification-statuses)
- [AI and Multimodal Capabilities](#ai-and-multimodal-capabilities)
- [3D Digital Twin](#3d-digital-twin)
- [Technology Stack](#technology-stack)
- [Project Structure](#project-structure)
- [Installation and Setup](#installation-and-setup)
- [API Documentation](#api-documentation)
- [Security and Responsible AI](#security-and-responsible-ai)
- [Current Implementation Status and Limitations](#current-implementation-status-and-limitations)
- [Future Roadmap](#future-roadmap)
- [Project Disclaimer](#project-disclaimer)
- [Conclusion](#conclusion)

---

## Project Overview

Frontline technicians often document inspections under difficult field conditions—ambient noise, dim or glaring lighting, handheld cameras, and bilingual or code-mixed speech. The resulting artifacts are difficult to verify consistently because:

- Spoken observations may omit exact component identifiers, contain ambiguous phrases, or contradict what appears in a photograph.
- Uploaded images can be motion-blurred, obscured by glare, dimly lit, or missing the required subject.
- Manual notes and disconnected PDF attachments rarely map cleanly back to individual checklist requirements.
- Free-form chat logs obscure what is actually supported by evidence versus what was only verbally reported.

FIELDWISE AI addresses these problems by organizing each inspection around a versioned task pack (`R01`–`R05` in the demonstration packs). Every spoken note, photograph, document, challenge, contradiction, and reviewer comment is linked to a specific requirement ID. AI services handle unstructured extraction (speech transcription, observation structuring, media quality descriptions, and cross-modal comparisons), while a separate deterministic engine computes workflow statuses. Authorized human reviewers remain responsible for all final technical or operational judgments.

---

## Core Innovation and USP

Rather than functioning as a standalone chatbot, FIELDWISE AI combines six connected mechanisms inside a single inspection lifecycle:

1. **Active Evidence Challenge Engine** — When required evidence is missing, blurred, obscured, irrelevant, or verbally uncertain, the system opens a tracked `EvidenceChallenge` bound to the requirement instead of silently accepting the claim. Superseded uploads remain preserved in history with `replacesEvidenceId` and `supersededById` links.
2. **Cross-Modal Contradiction Detection** — Pairs worker statements against visual/document descriptions extracted from uploaded media. When discrepancies occur (for example, a worker reports a lamp as normal while a photo shows an unlit/dark lens), the system records a `ContradictionRecord` and refuses to decide which source is objectively right.
3. **Evidence Dependency Graph** — Renders checklist requirements, voice records, active and historical evidence items, challenges, contradictions, and the overall workflow outcome as an interactive node-edge graph (`@xyflow/react`), making verification gaps traceable.
4. **Deterministic Task Verification** — Separates probabilistic AI extraction from rule-based status evaluation (`src/shared/verificationEngine.ts`). A verbal statement alone stays `WORKER_REPORTED` rather than being promoted to `SUPPORTED` without required media evidence.
5. **Confidence and Uncertainty Ledger** — Displays a four-part breakdown per requirement inside the inspection workspace: (1) *Worker Reported*, (2) *System Extracted*, (3) *Evidence Supports*, and (4) *What Remains Unknown*, paired with an `UncertaintyLevel` (`LOW`, `MEDIUM`, `HIGH`, `INDETERMINATE`).
6. **Human-in-the-Loop Expert Review** — Escalated or completed tasks flow into the Reviewer Workspace with comments, challenge resolution actions, and dossier export. Out-of-authority certification prompts are intercepted before reaching the LLM.

Together, these layers ensure that unstructured inputs are extracted by AI, challenged for sufficiency and consistency, evaluated deterministically, documented transparently with unknowns intact, and handed off to a human reviewer.

---

## System Architecture

FIELDWISE AI runs as a React 19 single-page application paired with an Express 4 backend (`server.ts`). In development, Express mounts Vite middleware on port `3000`; in production, Express serves the built `dist/` bundle alongside the `/api/*` routes.

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4, React Router v7, `@xyflow/react`, `recharts`, `three`, `jspdf`, `lucide-react`.
- **Backend:** Express 4 running TypeScript via `tsx` in development (or `node server.ts` per `package.json`), with Zod payload validation and server-side `@google/genai` calls.
- **AI Proxy:** Server-side Gemini client (`server/aiClient.ts`) keeping `GEMINI_API_KEY` out of browser bundles, with explicit local fallbacks on supported endpoints.
- **Authentication & Persistence:** Firebase Authentication (Google sign-in) and Cloud Firestore (`firebase-applet-config.json`, `firestore.rules`) combined with browser `localStorage` state management inside `src/context/AppContext.tsx`. Demo Mode bypasses Google sign-in locally and uses seeded demonstration records.
- **3D & Documents:** Procedural Three.js PBR digital twin (`InspectionPanel3D.tsx`, `panel3dTextures.ts`) and client-side PDF dossier generation (`pdfGenerator.ts` via `jspdf`).

```mermaid
flowchart TB
    subgraph Client["Frontend SPA (React 19 + Vite 8 + TypeScript)"]
        UI["Routes & Workspaces<br/>(Dashboard, Tasks, Workspace, Review, Lab, Settings)"]
        Twin["3D Digital Twin<br/>(Three.js FW-402A)"]
        Graph["Evidence Dependency Graph<br/>(@xyflow/react)"]
        PDF["PDF Dossier Builder<br/>(jsPDF)"]
        Ctx["AppContext State Manager<br/>(localStorage + partial Firestore sync)"]
        Det["Deterministic Verification Engine<br/>(src/shared/verificationEngine.ts)"]
    end

    subgraph Server["Express Backend (server.ts)"]
        API["/api/* Proxy Routes<br/>(Zod validation)"]
        Speech["speechService.ts"]
        Vision["visionService.ts"]
        Chal["challengeService.ts"]
        Guard["Out-of-Authority Guardrail"]
    end

    subgraph External["External Services"]
        Gemini["Google Gemini API<br/>(gemini-3.5-transcribe / gemini-helium)"]
        FBAuth["Firebase Authentication<br/>(Google Sign-In)"]
        FS["Cloud Firestore<br/>(firestore.rules)"]
    end

    UI --> Twin
    UI --> Graph
    UI --> PDF
    UI <--> Ctx
    Ctx --> Det
    Ctx <-->|"Auth state"| FBAuth
    Ctx -.->|"Task sync & prefs (partial)"| FS
    UI -->|"JSON + base64 media"| API
    API --> Speech
    API --> Vision
    API --> Chal
    Chal --> Guard
    Speech --> Gemini
    Vision --> Gemini
    Chal --> Gemini
```

> **Architecture Accuracy Note:** The dashed connection to Cloud Firestore reflects the current partial synchronization behavior (see [Current Implementation Status and Limitations](#current-implementation-status-and-limitations)). In the current codebase, backend `/api/*` routes do not connect to Firestore or verify Firebase ID tokens.

---

## Application Modules

| Module | Route / Location | Responsibility | Current Status |
|---|---|---|---|
| **Landing & Auth** | `/`, `/login` (`LandingPage.tsx`, `LoginPage.tsx`) | Product overview, embedded 3D twin, Google sign-in, and Demo Mode entry (`worker` / `reviewer`). | Implemented and verified |
| **Command Center** | `/dashboard` (`DashboardPage.tsx`) | KPI summary cards, workflow status pie chart, evidence quality bar chart, recent tasks, and activity timeline. | Implemented (charts mix active and superseded uploads) |
| **Field Tasks Directory** | `/tasks` (`TasksPage.tsx`) | Searchable, filterable task list and new-inspection creation form bound to active task packs. | Implemented and verified |
| **Guided Field Task Workspace** | `/tasks/:id` (`TaskWorkspacePage.tsx`) | Checklist stage stepper, voice capture/entry, camera/file upload, quick sample evidence triggers, copilot thread, Uncertainty Ledger, and toggleable 3D twin. | Partially verified (live AI calls not benchmarked; minor UI closure/state issues noted below) |
| **Voice Intelligence** | `server/speechService.ts` + Workspace | Audio transcription (`gemini-3.5-transcribe`) and structured observation extraction (`gemini-helium`) for English, Tamil, Hindi, and code-mixed speech, plus regex-based local fallback. | Implemented but not benchmarked |
| **Multimodal Evidence Intelligence** | `server/visionService.ts` + `/evidence` (`EvidencePage.tsx`) | Image/PDF quality assessment (blur, visibility, lighting, relevance, extracted text, limitations) and evidence repository with active/superseded filtering. | Implemented but not benchmarked |
| **Active Evidence Challenge Engine** | `verificationEngine.ts` + `AppContext.tsx` | Raises challenges for missing, unreadable, irrelevant, or conflicting evidence and preserves superseded files. | Partially implemented (see challenge/ID limitations) |
| **Cross-Modal Contradiction Detection** | `server/challengeService.ts` + Workspace | Compares worker statements with visual descriptions using Gemini or deterministic keyword fallback. | Partially implemented (text-level fallback only; nuanced conflict taxonomy not yet added) |
| **Evidence Dependency Graph** | `/evidence-graph/:taskId` (`EvidenceGraphPage.tsx`) | Interactive React Flow diagram linking requirements, voice notes, active/historical evidence, challenges, contradictions, and workflow outcome. | Implemented (sidebar link currently defaults to `TASK-2026-101`) |
| **Deterministic Verification Engine** | `src/shared/verificationEngine.ts` | Evaluates checklist requirements and assigns task workflow statuses independently of LLM output. | Partially implemented (completion gate & hardcoded `R05` caveats noted below) |
| **Confidence and Uncertainty Ledger** | Column 3 in `TaskWorkspacePage.tsx` | Per-requirement breakdown of worker-reported, system-extracted, evidence-supported, and unknown facts. | Implemented |
| **Task Completion Quality Dossier** | `/dossiers`, `/dossiers/:id` (`DossiersPage.tsx`, `DossierDetailPage.tsx`, `pdfGenerator.ts`) | Compiles dossier records, optional Gemini/template executive narrative, disclaimer, evidence log, and client-side PDF export. | Implemented (dossiers are not currently synced back to Firestore) |
| **Expert Review Workspace** | `/review` (`ReviewWorkspacePage.tsx`) | Queue for reviewing escalated or completed tasks, leaving comments, maintaining/resolving challenges, and marking tasks reviewed. | Partially implemented (actions stay local rather than persisting to Firestore) |
| **Task Pack Management** | `/task-packs` (`TaskPacksPage.tsx`) | Displays versioned demonstration task packs (`FW-INS-001`, `FW-INS-002`) and allows creating/editing packs in local state. | Partially implemented (not synced to Firestore; no inline rule editor) |
| **Analytics Dashboard** | `/analytics` (`AnalyticsPage.tsx`) | Derived metrics with `recharts` filtered by data origin (`LIVE` vs `SIMULATED`). | Partially implemented (requirement breakdown hardcodes `R01`–`R05`; no AI latency/cost telemetry) |
| **Demo Lab** | `/demo-lab` (`DemoLabPage.tsx`) | Five stress-test scenarios covering code-mixed speech, blurred labels, missing evidence, cross-modal conflict, and certification refusal. | Simulated (displays hardcoded pass indicators on several scenarios rather than asserting live engine outputs) |
| **Settings & Role-Based Access** | `/settings` (`SettingsPage.tsx`, `AppShell.tsx`, `firestore.rules`) | Profile, language, and facility preferences; Demo Mode role switcher (`worker`, `supervisor`, `reviewer`, `admin`); Firestore security rules for live users. | Partially implemented (no admin role-management UI; backend `/api/*` lacks auth verification) |

---

## End-to-End Workflow

```mermaid
flowchart TD
    S1["1. Worker opens assigned task<br/>(Task Pack FW-INS-001 / FW-INS-002)"] --> S2["2. Step through checklist stages<br/>(R01 to R05)"]
    S2 --> S3["3. Record or enter voice observation<br/>(en-US, ta-IN, hi-IN, ta-en, hi-en)"]
    S2 --> S4["4. Upload photo or PDF document<br/>(or attach simulated demo asset)"]
    S3 --> S5["5. Express /api/* processes speech<br/>(Gemini Live or SIMULATED_LOCAL)"]
    S4 --> S5B["5. Express /api/* analyzes media<br/>(Gemini Vision / PROCESSING_UNAVAILABLE)"]
    S5 --> S6["6. Evaluate quality, coverage &<br/>cross-modal consistency"]
    S5B --> S6
    S6 --> D{"Missing, unclear,<br/>or contradictory?"}
    D -->|"Yes"| S7["7. Open EvidenceChallenge /<br/>ContradictionRecord"]
    S7 --> S8["8. Worker submits corrective retake<br/>(prior artifact kept as superseded)"]
    S8 --> S6
    D -->|"No"| S9["9. Deterministic engine evaluates<br/>task-pack requirements & R05 confirmation"]
    S9 --> S10["10. Generate Task Completion<br/>Quality Dossier (+ PDF export)"]
    S10 --> S11["11. Reviewer inspects dossier in<br/>Reviewer Workspace & records action"]
```

1. **Task Access:** Worker signs in with Google or enters Demo Mode and selects or creates an inspection task tied to an active task pack.
2. **Guided Checklist:** The workspace steps through requirements `R01` (identification label), `R02` (indicator status), `R03` (external enclosure condition), `R04` (supplemental observation/log), and `R05` (worker confirmation).
3. **Voice Input:** Worker records microphone audio (sent to `/api/speech/transcribe`) or types a transcript (sent to `/api/speech/interpret`).
4. **Media Upload:** Worker captures a camera image, uploads an image/PDF file, or clicks a labelled `SIMULATED` quick-test sample button.
5. **AI Processing:** Express forwards requests to Gemini when `GEMINI_API_KEY` is configured; otherwise, speech interpretation, contradiction comparison, dossier narrative, and assistant replies can fall back to explicit deterministic templates.
6. **Quality & Consistency Check:** Media quality (`blurStatus`, `visibility`, `lighting`, `targetObjectVisible`, `relevantToRequirement`) is recorded, and voice-vs-media comparison runs when both exist.
7. **Challenge Generation:** Missing media, blurry images, uncertain speech, or detected mismatches generate tracked `EvidenceChallenge` or `ContradictionRecord` entries.
8. **Corrective Evidence:** Uploading a replacement preserves the superseded photo in the immutable session history (`isActive: false`, `supersededById`).
9. **Deterministic Evaluation:** `evaluateTaskDeterministically` computes each requirement status and the overall `WorkflowStatus`.
10. **Dossier Generation:** Generates a `QualityDossier` with checklist evaluations, evidence history, open challenges/contradictions, disclaimer, and downloadable PDF.
11. **Expert Review:** Technical reviewers examine flagged or ready dossiers in `/review`, add comments, maintain or resolve challenges, and mark tasks reviewed.

---

## Evidence and Verification Statuses

### Task-Level `WorkflowStatus`

Defined in `src/shared/types.ts`:

| Status | Meaning |
|---|---|
| `INCOMPLETE` | Mandatory checklist items have not yet been started or confirmed. |
| `AWAITING_EVIDENCE` | One or more mandatory items are missing evidence or need a clearer retake. |
| `REVIEW_REQUIRED` | At least one unresolved contradiction or escalated issue requires human technical review. |
| `READY_FOR_EXPERT_REVIEW` | Non-confirmation requirements meet the engine's current completion check and worker confirmation has been recorded on `R05`. |

### Requirement-Level `ObservationStatus`

Defined in `src/shared/types.ts`:

| Status | Meaning |
|---|---|
| `NOT_STARTED` | No voice observation or media artifact recorded for the requirement. |
| `PENDING` | Item initialized or awaiting processing. |
| `WORKER_REPORTED` | Worker provided a spoken or written statement without sufficient corroborating media evidence. |
| `EVIDENCE_SUBMITTED` | Supporting file attached and awaiting or undergoing evaluation. |
| `SUPPORTED` | Required evidence and observations satisfy checklist criteria with acceptable clarity and no active conflicts. |
| `PARTIALLY_SUPPORTED` | Partial evidence or minor limitations remain (for example, slight blur, dim lighting, or pending clarification). |
| `UNCLEAR` | Evidence quality (blur, glare, obscurity) or ambiguous speech prevents reliable reading. |
| `MISSING` | Mandatory evidence required by the task pack has not been supplied. |
| `CONTRADICTORY` | Spoken observation and uploaded evidence disagree; requires additional evidence or human review. |
| `REQUIRES_EXPERT_REVIEW` | Explicitly flagged for authorized human technical review. |

> All statuses describe **evidence collection and checklist workflow state only**. None of these labels certify that equipment is safe, compliant, fault-free, or approved for service.

---

## AI and Multimodal Capabilities

All generative AI calls are executed exclusively on the server through `@google/genai` (`ai.interactions.create`) inside `server/`:

| Capability | Backend Service | Model Used | Fallback When Unconfigured / Failing |
|---|---|---|---|
| **Speech Transcription** | `server/speechService.ts` (`transcribeAudioBuffer`) | `gemini-3.5-transcribe` (`audioAi`, `v1beta`) | Throws error (`PROCESSING_UNAVAILABLE`) |
| **Speech Interpretation** | `server/speechService.ts` (`interpretSpeechTranscript`) | `gemini-helium` (JSON schema, `thinking_level: 'low'`) | Optional regex/clause parser returning `processingMode: "SIMULATED_LOCAL"` when `allowLocalFallback` is true |
| **Image & PDF Analysis** | `server/visionService.ts` (`analyzeEvidenceMedia`) | `gemini-helium` (JSON schema, `thinking_level: 'low'`) | Throws error (`PROCESSING_UNAVAILABLE`); UI demo sample buttons supply labelled `SIMULATED_LOCAL` metadata |
| **Cross-Modal Comparison** | `server/challengeService.ts` (`compareCrossModalEvidence`) | `gemini-helium` (JSON schema, `thinking_level: 'low'`) | Optional keyword heuristic returning `processingMode: "SIMULATED_LOCAL"` when `allowLocalFallback` is true |
| **Dossier Narrative** | `server/challengeService.ts` (`generateDossierNarrative`) | `gemini-helium` (`thinking_level: 'low'`) | Deterministic template returning `mode: "DETERMINISTIC_TEMPLATE"` |
| **Guarded Assistant Reply** | `server/challengeService.ts` (`handleCopilotQuestion`) | `gemini-helium` (`thinking_level: 'low'`) | Out-of-authority guardrail returns `mode: "GUARDRAIL"` before any LLM call; fallback returns `mode: "DETERMINISTIC_TEMPLATE"` |

### Supported Language Options

The UI and speech interpretation schema define five language codes (`SupportedLanguage` in `src/shared/types.ts`):

- `en-US` — English
- `ta-IN` — Tamil
- `hi-IN` — Hindi
- `ta-en` — Tamil-English code-mixed
- `hi-en` — Hindi-English code-mixed

Live transcription and interpretation quality across accents, industrial noise, and Tamil/Hindi scripts has **not** been formally benchmarked in this repository.

### Live vs. Simulated Output Transparency

Responses and stored records track origin/mode explicitly via `dataOrigin` (`LIVE` | `SIMULATED`), `processingStatus` / `processingMode` (`PROCESSED`, `GEMINI_LIVE`, `SIMULATED_LOCAL`, `PROCESSING_UNAVAILABLE`), and `narrativeMode` (`GEMINI_LIVE` | `DETERMINISTIC_TEMPLATE`).

---

## 3D Digital Twin

`src/components/InspectionPanel3D.tsx` and `src/components/panel3dTextures.ts` implement an interactive Three.js representation of the fictional industrial control cabinet **Panel `FW-402A`**, embedded on the Landing page and toggleable inside `/tasks/:id`:

- **Enclosure & Stage:** Procedural powder-coated cabinet textures, concrete bay floor, hazard floor markings, stainless piano hinge, brass padlocks, riveted `R01 · ID PLATE` laser-etched nameplate, armored bottom cables, and lower-right junction box `JB-A1`.
- **Exterior Instrumentation:** Live animated HMI canvas display (includes `CHECK R02: POWER LAMP UNCONFIRMED` alert strip), analog ammeter, 22mm pilot lights, selector switches, and E-stop button.
- **Interior Inspection:** Swinging door (`Open Door` / `Close Door`) exposing internal components including `MAIN 100A` breaker, `PLC-FW01` unit, copper busbars, miniature breakers, relays, terminal blocks, ducts, and wire harnesses, paired with interior lighting that activates when opened.
- **Interactive Controls:** `OrbitControls` drag/zoom, four camera presets (`Overview`, `R01`, `R02`, `R03`), reticle brackets shown on `R01`/`R02` when the door is closed, and an `Explode` / `Assemble` layer separation toggle.
- **Role in Inspection:** Helps workers and evaluators spatially connect checklist IDs (`R01` nameplate, `R02` indicator cluster, `R03` full exterior) to the physical cabinet areas being photographed.

---

## Technology Stack

Verified directly against `package.json`:

| Technology | Version | Purpose | Actual Usage in Project |
|---|---|---|---|
| React / React DOM | `^19.0.1` | UI library | SPA rendering, context state, hooks |
| TypeScript | `^7.0.2` | Type safety | Frontend, backend, and shared types (`tsc --noEmit`) |
| Vite | `^8.3.0` | Bundler / dev server | Middleware in dev (`server.ts`), production build (`dist/`) |
| Tailwind CSS (`@tailwindcss/vite`) | `^4.3.3` | Styling | Utility CSS via `@import "tailwindcss";` in `src/index.css` |
| React Router DOM | `^7.18.8` | Routing | 14 client routes with `WorkspaceGate` auth check |
| Express | `^4.21.2` | HTTP server | `/api/*` proxy routes, Vite dev middleware, static `dist/` serving |
| `@google/genai` | `^2.4.0` | AI SDK | Server-side `interactions.create` calls for speech, vision, comparison, narrative, and copilot |
| Zod | `^4.6.7` | Schema validation | Request payload validation in `server.ts` and AI JSON output parsing |
| Firebase | `^13.5.1` | Auth & database | Google sign-in (`firebase/auth`) and Cloud Firestore (`firebase/firestore`) |
| Three.js (`@types/three`) | `^0.188.0` | 3D graphics | Interactive `FW-402A` industrial cabinet digital twin |
| `@xyflow/react` | `^13.1.0` | Node graph UI | Interactive Evidence Dependency Graph |
| Recharts | `^3.11.3` | Data visualization | Command Center and Analytics charts |
| jsPDF | `^4.2.1` | PDF export | Client-side Quality Dossier PDF generation |
| Lucide React | `^0.546.0` | Icons | Consistent iconography across navigation and cards |
| dotenv | `^17.2.3` | Env loading | Loaded via `import 'dotenv/config'` in `server.ts` |
| tsx | `^4.21.0` | TS execution | Runs `server.ts` in `npm run dev` |
| multer (`@types/multer`) | `^2.5.0` / `^2.3.0` | Installed dependency | Present in `package.json`; not currently used by `server.ts` (uploads arrive as base64 JSON) |

---

## Project Structure

Verified against the current workspace tree:

```text
├── .env.example
├── .gitignore
├── README.md
├── bun.lock
├── firebase-applet-config.json
├── firebase-blueprint.json
├── firestore.rules
├── index.html
├── metadata.json
├── package.json
├── server.ts                          # Express app, /api/* routes, Vite dev middleware / static serving
├── tsconfig.json
├── vite.config.ts                     # React + Tailwind plugins & copy-unbundled-src-assets plugin
├── public/
│   └── assets/                        # Static public assets directory
├── server/
│   ├── aiClient.ts                    # GoogleGenAI clients (default & v1beta) and error formatting
│   ├── challengeService.ts            # Cross-modal comparison, dossier narrative, guarded copilot
│   ├── speechService.ts               # Audio transcription, transcript interpretation, local fallback
│   └── visionService.ts               # Image and PDF quality analysis via Gemini
└── src/
    ├── App.tsx                        # Route definitions and WorkspaceGate
    ├── index.css                      # Tailwind CSS import and global typography/styles
    ├── main.tsx                       # React root mount
    ├── assets/
    │   └── images/
    │       ├── evidence_enclosure_exterior_1798533714549.jpg
    │       ├── evidence_indicator_amber_1798533715884.jpg
    │       ├── evidence_label_blurred_1798533714048.jpg
    │       ├── evidence_label_clear_1798533713961.jpg
    │       └── hero_field_inspection_1798533712023.jpg
    ├── components/
    │   ├── AppShell.tsx               # Sidebar navigation, mobile drawer, role switcher, top header
    │   ├── ErrorBoundary.tsx          # React error boundary
    │   ├── InspectionPanel3D.tsx      # Three.js FW-402A digital twin and controls
    │   ├── SafeImage.tsx              # Image wrapper with fallback handling
    │   ├── StatusIndicator.tsx        # Workflow & requirement status badges
    │   └── panel3dTextures.ts         # Procedural CanvasTexture generators
    ├── context/
    │   └── AppContext.tsx             # Auth, Demo Mode, tasks, dossiers, audit logs, local/Firestore state
    ├── lib/
    │   ├── apiClient.ts               # Typed fetch wrappers for /api/*
    │   ├── firebase.ts                # Firebase initialization & Firestore error helper
    │   └── pdfGenerator.ts            # jsPDF Quality Dossier builder
    ├── pages/
    │   ├── AnalyticsPage.tsx
    │   ├── DashboardPage.tsx
    │   ├── DemoLabPage.tsx
    │   ├── DossierDetailPage.tsx
    │   ├── DossiersPage.tsx
    │   ├── EvidenceGraphPage.tsx
    │   ├── EvidencePage.tsx
    │   ├── LandingPage.tsx
    │   ├── LoginPage.tsx
    │   ├── ReviewWorkspacePage.tsx
    │   ├── SettingsPage.tsx
    │   ├── TaskPacksPage.tsx
    │   ├── TaskWorkspacePage.tsx
    │   └── TasksPage.tsx
    └── shared/
        ├── demoData.ts                # Fictional packs (FW-INS-001/002), demo tasks, stress scenarios
        ├── types.ts                   # Shared TypeScript interfaces & union types
        └── verificationEngine.ts      # Deterministic evaluation, disclaimer, out-of-authority check
```

---

## Installation and Setup

### Prerequisites

- **Node.js:** Modern LTS release (Node.js 22+ recommended if running `node server.ts` directly; earlier Node releases require `tsx` to execute `server.ts`).
- **npm:** Bundled with Node.js.
- **Git:** For cloning the repository.
- **Optional for live AI:** A Google Gemini API key.
- **Optional for live auth/cloud sync:** A Firebase project with Google Sign-In and Cloud Firestore enabled.

### 1. Clone and Install Dependencies

```powershell
git clone <YOUR_REPOSITORY_URL>
cd <YOUR_PROJECT_FOLDER>
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env`:

- **Windows (PowerShell):**
  ```powershell
  Copy-Item .env.example .env
  ```
- **Windows (Command Prompt):**
  ```cmd
  copy .env.example .env
  ```
- **macOS / Linux:**
  ```bash
  cp .env.example .env
  ```

Edit `.env` with your own values (never commit `.env`):

```env
GEMINI_API_KEY="YOUR_GEMINI_API_KEY"
APP_URL="http://localhost:3000"
```

- `GEMINI_API_KEY` is read strictly server-side by `server/aiClient.ts`. If omitted or left as the placeholder, `GET /api/health` reports `geminiConfigured: false`, Demo Mode continues with explicit fallback templates where supported, and live vision/transcription calls return unavailable errors.
- `PORT` is optional (defaults to `3000` in `server.ts`).

### 3. Configure Firebase (Optional for Demo Mode)

The client initializes Firebase from `firebase-applet-config.json` (`src/lib/firebase.ts`). To connect your own Firebase project:

1. Replace the placeholder values in your local `firebase-applet-config.json`:
   ```json
   {
     "projectId": "<YOUR_FIREBASE_PROJECT_ID>",
     "appId": "<YOUR_FIREBASE_APP_ID>",
     "apiKey": "<YOUR_FIREBASE_WEB_API_KEY>",
     "authDomain": "<YOUR_AUTH_DOMAIN>",
     "firestoreDatabaseId": "<YOUR_FIRESTORE_DATABASE_ID>",
     "storageBucket": "<YOUR_STORAGE_BUCKET>",
     "messagingSenderId": "<YOUR_SENDER_ID>"
   }
   ```
2. Deploy `firestore.rules` to your Firestore database and enable Google Sign-In in Firebase Authentication.
3. Without live Firebase sign-in, you can still explore the application via **Demo Mode** on `/login`.

### 4. Available Scripts & Startup Commands

Scripts defined in `package.json`:

| Command | Underlying Script | Purpose |
|---|---|---|
| `npm run dev` | `tsx server.ts` | Starts Express + Vite middleware on `http://localhost:3000` |
| `npm run lint` | `tsc --noEmit` | Runs TypeScript type-checking (no ESLint/test runner configured) |
| `npm run build` | `vite build` | Builds the frontend bundle into `dist/` and copies `src/assets` into `dist/src/assets` |
| `npm start` | `node server.ts` | Starts the Express server directly (requires Node.js with native TypeScript execution) |
| `npm run preview` | `vite preview` | Previews the static `dist/` frontend without `/api/*` routes |
| `npm run clean` | `rm -rf dist server.js` | Removes build output (POSIX command; on Windows PowerShell use `Remove-Item -Recurse -Force dist -ErrorAction SilentlyContinue`) |

#### Running a Production Build on Windows (PowerShell)

```powershell
npm run build
$env:NODE_ENV="production"
npm start
```

If your installed Node.js version does not execute `.ts` files directly, run the server with `tsx` instead:

```powershell
$env:NODE_ENV="production"
npx tsx server.ts
```

#### Running a Production Build on macOS / Linux

```bash
npm run build
NODE_ENV=production npm start
```

---

## API Documentation

All endpoints are registered in `server.ts`. JSON request bodies are capped at `20mb` (`express.json({ limit: '20mb' })`).

| Method & Path | Purpose | Key Request Fields (Zod) | Response / Fallback Behavior |
|---|---|---|---|
| `GET /api/health` | Service configuration check (exposes no secrets) | None | `{ ok, geminiConfigured, services: { speechTranscription, visionAnalysis, verificationEngine } }` |
| `POST /api/speech/transcribe` | Transcribe base64 audio recording | `base64Audio` (string, 20–16M chars), `mimeType` (string), `languageHint?` (string) | `{ transcript, processingMode: "GEMINI_LIVE" }` or error with `processingMode: "PROCESSING_UNAVAILABLE"` |
| `POST /api/speech/interpret` | Structure code-mixed speech transcript into checklist observations | `transcript` (1–4000), `language` (default `'en-US'`), `requirementId`, `requirementTitle`, `requirementDescription`, `allowLocalFallback?` | `{ result, processingMode: "GEMINI_LIVE" }`; if `allowLocalFallback: true` on error, returns `processingMode: "SIMULATED_LOCAL"` |
| `POST /api/vision/analyze` | Analyze uploaded image or PDF against a requirement | `base64Data` (20–16M chars), `mimeType`, `filename`, `requirementId`, `requirementTitle`, `requirementDescription` | `{ result, processingMode: "GEMINI_LIVE" }` or error with `processingMode: "PROCESSING_UNAVAILABLE"` |
| `POST /api/challenge/compare` | Compare spoken observation vs. visual/document description | `requirementId`, `requirementTitle`, `workerStatement`, `visualDescription`, `extractedText` (string[]), `allowLocalFallback?` | `{ result, processingMode: "GEMINI_LIVE" }`; if `allowLocalFallback: true` on error, returns deterministic keyword fallback (`processingMode: "SIMULATED_LOCAL"`) |
| `POST /api/dossier/narrative` | Generate neutral 3–4 sentence dossier executive summary | `taskCode`, `taskPackVersion`, `equipmentTag`, `workflowStatus`, `evaluationsSummary`, `openChallenges`, `unresolvedContradictions` | `{ narrative, mode: "GEMINI_LIVE" }` or HTTP 200 `{ narrative, mode: "DETERMINISTIC_TEMPLATE" }` on failure |
| `POST /api/assistant/respond` | Guarded copilot response within task/safety boundaries | `message` (1–3000), `taskCode`, `currentRequirement`, `workflowStatus` | `{ reply, refused, mode: "GUARDRAIL" \| "GEMINI_LIVE" \| "DETERMINISTIC_TEMPLATE" }` |

Validation failures return HTTP `400` with `{ error: "..." }`. Upstream Gemini failures on non-fallback endpoints return mapped statuses (`401`, `403`, `429`, or `502`).

---

## Security and Responsible AI

### Controls Currently Present

- **Server-Side API Key Handling:** `GEMINI_API_KEY` is accessed only in `server/aiClient.ts` and never sent to the browser.
- **Basic HTTP Headers:** Express disables `x-powered-by` and sets `X-Content-Type-Options: nosniff` and `Referrer-Policy: strict-origin-when-cross-origin`.
- **Zod Request & Output Validation:** Request payloads in `server.ts` and structured Gemini JSON outputs in `server/` are validated against Zod schemas.
- **Human-in-the-Loop Boundary:** Deterministic out-of-authority filtering (`detectOutOfAuthorityRequest`) runs before Gemini in `/api/assistant/respond`, and dossiers include an explicit non-certification disclaimer.
- **Firestore Security Rules Baseline:** `firestore.rules` uses default-deny, requires verified email for live access, isolates user-owned records, restricts task-pack management and deletion to the admin account, and keeps `auditLogs` append-only.
- **Separation of AI and Verification Logic:** Checklist status transitions are computed deterministically in `src/shared/verificationEngine.ts`, not returned directly as raw LLM prose.
- **Evidence History Preservation:** Replaced photos remain stored as superseded items (`isActive: false`) instead of being deleted in place.

### Important Known Gaps

- **No authentication on `/api/*`:** Express AI proxy routes do not currently verify Firebase ID tokens or enforce rate limiting, request timeouts, or retry/backoff policies.
- **Prompt fencing & input hygiene:** Worker transcripts, filenames, and extracted document text are interpolated directly into LLM prompts without explicit untrusted-data delimiters; unrecognized audio/image MIME types are coerced (`audio/webm` / `image/jpeg`) instead of rejected with HTTP `400`.
- **Limited guardrail coverage:** The out-of-authority check is regex-based and may miss paraphrased or code-mixed certification requests.
- **Firestore rule breadth:** Nested `payload` maps lack deep schema constraints, non-admin users can list inactive draft task packs, and `auditLogs` list rules restrict reviewers from reading team-wide task audit trails.
- **Client-side RBAC in Demo Mode:** Demo Mode allows switching roles freely for exploration; live access relies on Firestore rules (not yet paired with backend API token checks).

---

## Current Implementation Status and Limitations

| Status Category | Capabilities |
|---|---|
| **Implemented and Verified** | React 19 SPA with 14 routes; Tailwind CSS v4 layout; `FW-402A` Three.js digital twin (exterior, door swing, interior components, camera presets, explode view); Evidence Dependency Graph UI; client-side PDF dossier export; TypeScript compilation (`tsc --noEmit`) and production Vite build. |
| **Implemented but Not Verified** | Live Gemini speech transcription (`gemini-3.5-transcribe`), code-mixed interpretation, multimodal image/PDF analysis, live cross-modal comparison, and live narrative generation (require an active API key and have not been evaluated against a labelled dataset). |
| **Partially Implemented** | Deterministic verification engine (`PARTIALLY_SUPPORTED` can pass the current confirmation check, media-type matching checks `photo` or `document` loosely, and `R05` is hardcoded rather than driven purely by `TaskPack.validationRules`); Firestore synchronization (dossiers, reviewer actions, task-pack edits, and audit logs remain local only, and uploaded media blobs are stripped before cloud save); Analytics (`R01`–`R05` hardcoded, no AI telemetry); Challenge/contradiction resolution (uses short timestamp IDs and substring matching in reviewer resolution). |
| **Simulated** | Demonstration task packs (`FW-INS-001`, `FW-INS-002`), preloaded tasks (`TASK-2026-101`–`103`), quick-test sample evidence buttons, local speech/contradiction fallbacks (`SIMULATED_LOCAL`), and several `DemoLabPage` test cards showing hardcoded pass indicators instead of executing live engine assertions. |
| **Not Implemented** | Automated test suite (unit/integration/E2E), labelled AI evaluation dataset and benchmark metrics, backend Firebase token verification and rate limiting, offline-first IndexedDB capture/sync queue, cloud blob storage for uploaded photos/audio, client-side image compression and deterministic blur pre-check, SHA-256 evidence provenance/tamper hashing, and AI latency/token/cost telemetry. |

Additional technical notes from codebase inspection:
- `AppShell.tsx` hardcodes the sidebar `Evidence Graph` link to `/evidence-graph/TASK-2026-101`, which may not exist for live Firestore users without the demo task.
- Superseded PDF items in `TaskWorkspacePage.tsx` history render an image tag instead of a document icon preview.
- `InspectionPanel3D.tsx` runs a continuous animation loop without pausing when scrolled offscreen or when the browser tab is hidden.

---

## Future Roadmap

The following items are **planned improvements** and are not yet implemented:

- **Security & Sync Hardening:** Verify Firebase ID tokens on `/api/*`, add rate limiting/timeouts/retries, reject invalid MIME types strictly, and complete bidirectional Firestore sync for dossiers, reviewer actions, task packs, and audit logs (plus persistent cloud media storage).
- **Deterministic Engine Tightening:** Require strict `SUPPORTED` status and exact media-type matching before reaching `READY_FOR_EXPERT_REVIEW`, evaluate `TaskPack.validationRules` dynamically, and replace short/substring IDs with collision-safe identifiers.
- **Automated Testing & AI Evaluation Lab:** Add unit tests for `verificationEngine.ts`, make `DemoLabPage` run real assertions, and introduce a labelled multimodal evaluation set measuring accuracy, precision/recall, false challenges, and latency honestly.
- **Offline-First Field Capture:** Replace brittle `localStorage`-only persistence for media with an IndexedDB capture queue supporting queued uploads and sync-state indicators.
- **Evidence Provenance & Integrity:** Compute SHA-256 hashes for uploaded media and duplicate detection, and include a verifiable dossier integrity digest in PDF exports.
- **Improved Multilingual Guardrails & Pre-LLM Checks:** Fence untrusted worker inputs in prompts, expand out-of-authority detection for paraphrased and Tamil/Hindi requests, and add client-side image compression plus local blur/brightness checks prior to Gemini Vision calls.
- **AI Telemetry & Cost Analytics:** Capture per-request latency, retry count, input byte size, and token usage metadata in backend logs and Analytics.
- **3D & UI Performance Optimization:** Modularize `InspectionPanel3D.tsx`, cache procedural textures across route mounts, and pause rendering via `IntersectionObserver` / `visibilitychange`.

---

## Project Disclaimer

FIELDWISE AI is an **evidence collection and checklist verification demonstration assistant** built around fictional industrial inspection packs (`FW-INS-001`, `FW-INS-002`) and a fictional unit (`FW-402A`). It does **not** implement real-world engineering codes, electrical standards, or safety regulations, and it must **never** be used to independently certify equipment safety, regulatory compliance, defect-free status, or operational approval. All technical decisions require authorized human review.

---

## Conclusion

FIELDWISE AI brings together voice-first multilingual observation capture, multimodal image and document inspection, active evidence challenges, cross-modal contradiction checks, deterministic requirement evaluation, an interactive 3D equipment digital twin, and review-ready PDF dossiers in a single full-stack application. While key live-AI evaluation, backend hardening, cloud-sync, and automated testing milestones remain on the roadmap, the current repository establishes a clear, transparent foundation for human-in-the-loop frontline field verification.
