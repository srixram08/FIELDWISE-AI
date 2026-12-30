# FIELDWISE AI
### Voice. Vision. Verification. Evidence.

**An AI-powered Field Evidence Intelligence and Verification Platform for Frontline Workers.**

FIELDWISE AI transforms unstructured field observations into structured, evidence-linked, and expert-review-ready task completion dossiers using multilingual voice intelligence, multimodal AI, active evidence challenges, and deterministic verification.

---

## Overview

Frontline workers perform inspections and field operations using verbal observations, photographs, documents, and manual checklists. However, important information can be missed, evidence may be unclear, and conflicting observations can make verification difficult.

**FIELDWISE AI addresses this challenge by introducing an intelligent field-task copilot** that guides workers through structured inspections, analyzes submitted evidence, identifies missing or inconsistent information, and prepares organized reports for expert review.

Rather than simply collecting information, FIELDWISE AI actively evaluates evidence quality and requests corrective submissions when necessary.

## Core Innovation & USP

### 1. Active Evidence Challenge Engine
Identifies missing, unclear, or insufficient evidence and asks workers to provide specific corrective information or clearer photographs.

### 2. Cross-Modal Contradiction Detection
Compares spoken observations, photographs, and documents to identify potential inconsistencies across different evidence sources.

### 3. Evidence Dependency Graph
Creates traceable relationships between checklist requirements, worker observations, uploaded evidence, verification results, and unresolved issues.

### 4. Deterministic Verification Engine
Uses predefined task-pack validation rules to evaluate inspection completeness independently of generative AI interpretation.

### 5. Confidence & Uncertainty Ledger
Distinguishes worker-reported information, AI-extracted observations, evidence-supported findings, and unresolved uncertainty.

### 6. Task Completion Quality Dossier
Transforms field observations and verification results into a structured report designed for professional expert review.

---

## How It Works

1. **Task Assignment:** Workers access their assigned inspection tasks.
2. **Guided Inspection:** The system presents structured checklist requirements.
3. **Voice Input:** Workers describe observations naturally using supported speech inputs.
4. **Evidence Capture:** Photographs and documents are uploaded.
5. **Multimodal Analysis:** AI processes available voice, image, and document information.
6. **Evidence Challenges:** Missing or insufficient evidence triggers targeted corrective requests.
7. **Contradiction Detection:** The system identifies potential inconsistencies between observations and evidence.
8. **Deterministic Verification:** Task-pack rules evaluate requirement completion.
9. **Dossier Generation:** A structured Task Completion Quality Dossier is generated.
10. **Expert Review:** Reviewers examine the submitted evidence and unresolved issues.

---

## System Architecture

```mermaid
flowchart TD
    A[Frontline Worker] --> B[React Field Task Workspace]

    B --> C[Voice Intelligence]
    B --> D[Image and Document Evidence]

    C --> E[Express Backend]
    D --> E

    E --> F[Gemini AI Services]

    F --> G[Observation Extraction]
    F --> H[Evidence Analysis]
    F --> I[Contradiction Detection]

    G --> J[Evidence Challenge Engine]
    H --> J
    I --> J

    J --> K[Deterministic Verification Engine]
    K --> L[Evidence Dependency Graph]
    L --> M[Task Completion Quality Dossier]

    M --> N[Expert Review Workspace]

    B --> O[Firebase Authentication]
    B --> P[Firestore and Local Persistence]
```

## Key Application Modules

| Module | Purpose |
|---|---|
| Command Center | Overview of field operations and task progress |
| Guided Field Task Workspace | Checklist-driven inspection experience |
| Voice Intelligence | Speech transcription and interpretation |
| Multimodal Evidence Intelligence | Image and document processing |
| Evidence Challenge Engine | Requests corrective evidence |
| Cross-Modal Contradiction Detection | Identifies potential inconsistencies |
| Evidence Dependency Graph | Visualizes evidence relationships |
| Deterministic Verification Engine | Evaluates predefined task rules |
| Confidence & Uncertainty Ledger | Tracks evidence confidence and uncertainty |
| Quality Dossier | Generates structured task reports |
| Reviewer Workspace | Supports expert review |
| Task Pack Management | Organizes inspection requirements |
| Analytics Dashboard | Displays task and evidence analytics |
| Demo Lab | Demonstrates predefined stress scenarios |
| Settings | Application configuration and access controls |

## AI & Multimodal Intelligence

FIELDWISE AI integrates Google Gemini through backend services for:

- Speech transcription.
- Spoken observation interpretation.
- Image evidence analysis.
- Evidence comparison.
- Dossier narrative generation.
- Context-aware assistant responses.

The platform also provides deterministic and simulated fallback mechanisms where live AI functionality is unavailable.

**Note:** Simulated responses are distinguished from live AI processing. AI-generated interpretations are not treated as professional certification.

## 3D Digital Twin — FW-402A

The platform includes an interactive Three.js visualization of an industrial electrical control cabinet.

Features include:

- Photorealistic industrial cabinet visualization.
- Physically based rendering and materials.
- Interactive door opening and closing.
- Interior electrical component visualization.
- Exploded and assembled component views.
- Camera presets for inspection areas.
- Interactive inspection-oriented visualization.

The digital twin enhances the visual inspection experience and provides a more engaging environment for understanding inspection requirements.

## Technology Stack

| Category | Technologies |
|---|---|
| Frontend | React 19, TypeScript |
| Build Tool | Vite 8 |
| Styling | Tailwind CSS |
| Backend | Node.js, Express |
| AI Integration | Google Gemini API |
| Authentication | Firebase Authentication |
| Database | Cloud Firestore |
| 3D Visualization | Three.js |
| Evidence Visualization | React Flow |
| Charts | Recharts |
| PDF Generation | jsPDF |
| Icons | Lucide React |

## Project Structure

The application is organized into frontend pages, shared verification logic, backend AI services, reusable components, and Firebase integration.

```text
FIELDWISE-AI/
├── src/
│   ├── components/
│   ├── context/
│   ├── pages/
│   ├── shared/
│   │   ├── verificationEngine.ts
│   │   └── demoData.ts
│   └── ...
├── server/
│   ├── speechService.ts
│   ├── visionService.ts
│   └── challengeService.ts
├── server.ts
├── firestore.rules
├── firebase-blueprint.json
├── package.json
├── README.md
└── ...
```

*Refer to the repository for the complete directory structure.*

## Getting Started

### Prerequisites

- Node.js
- npm
- Firebase project configuration
- Google Gemini API key

### Installation

```bash
git clone <YOUR_REPOSITORY_URL>
cd FIELDWISE-AI
npm install
```

### Environment Configuration

Configure the required environment variables using the project's existing environment configuration.

```env
GEMINI_API_KEY=your_gemini_api_key
```

Add Firebase configuration using the actual variable names expected by the application.

Never commit API keys, private credentials, or service-account secrets.

### Run the Application

Use the available scripts defined in `package.json`:

```bash
npm run dev
```

### Production Build

```bash
npm run build
```

Check `package.json` for the exact development, server, and production scripts available in your repository.

## Verification & Workflow Statuses

### Task Workflow

- `INCOMPLETE`
- `AWAITING_EVIDENCE`
- `REVIEW_REQUIRED`
- `READY_FOR_EXPERT_REVIEW`

### Evidence Observation Status

- `NOT_STARTED`
- `PENDING`
- `WORKER_REPORTED`
- `EVIDENCE_SUBMITTED`
- `SUPPORTED`
- `PARTIALLY_SUPPORTED`
- `UNCLEAR`
- `MISSING`
- `CONTRADICTORY`
- `REQUIRES_EXPERT_REVIEW`

These statuses represent task and evidence workflow states, not independent professional safety or compliance certification.

## Security & Responsible AI

FIELDWISE AI is designed around responsible AI-assisted field workflows.

Key principles:

- Human experts retain responsibility for professional decisions.
- AI interpretations remain distinguishable from verified evidence.
- Deterministic validation follows predefined task-pack rules.
- Worker-submitted content is treated as untrusted input.
- Unresolved evidence and contradictions remain visible for review.
- Simulated AI responses are not represented as live AI results.

Some security and persistence capabilities remain under development and require further validation.

## Current Implementation Status

The current implementation includes the main frontend workflows, 3D digital twin, backend AI service integrations, task verification baseline, evidence management, and dossier generation.

Areas requiring further engineering and validation include:

- Complete Firestore synchronization across all application entities.
- Backend authentication and API protection.
- Automated verification and AI evaluation test suites.
- Reliable multilingual AI benchmarking.
- Offline-first evidence capture and synchronization.
- Cryptographic evidence provenance.
- Actual AI latency, token, and cost measurement.

Live AI accuracy and cross-device persistence should not be considered benchmark-verified until tested.

## Future Roadmap

- **Offline-First Field Capture:** Allow workers to capture evidence without continuous internet connectivity.
- **AI Evaluation Lab:** Compare AI model accuracy, latency, and processing cost.
- **Evidence Provenance:** Introduce SHA-256 evidence hashing and integrity tracking.
- **Advanced Multilingual Intelligence:** Improve speech understanding across Indian languages and code-mixed conversations.
- **Performance Optimization:** Improve image processing, backend efficiency, and 3D rendering.
- **Advanced Analytics:** Introduce measured AI reliability and evidence-quality metrics.

## Project Disclaimer

FIELDWISE AI is an AI-assisted platform for field-task guidance, evidence collection, and checklist verification.

It does not independently certify equipment safety, engineering compliance, or other regulated professional conclusions. Final decisions must remain with qualified human professionals.

---

## Conclusion

FIELDWISE AI bridges the gap between frontline observations and professional verification.

By combining voice-first interaction, multimodal evidence intelligence, active evidence challenges, deterministic validation, and traceable reporting, the platform aims to make field-task completion more structured, transparent, and reviewable.

**FIELDWISE AI — Turning Field Observations into Verifiable Evidence.**
