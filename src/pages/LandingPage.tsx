import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  CheckCircle2,
  FileCheck2,
  GitBranch,
  Mic,
  ShieldAlert,
} from 'lucide-react';
import { DEMO_ASSETS } from '../shared/demoData.ts';
import { useApp } from '../context/AppContext.tsx';
import { SafeImage } from '../components/SafeImage.tsx';
import { InspectionPanel3D } from '../components/InspectionPanel3D.tsx';

export function LandingPage() {
  const { enterDemoMode, user } = useApp();
  const navigate = useNavigate();

  const handleEnterWorkspace = () => {
    if (!user) {
      navigate('/login');
    } else {
      navigate('/dashboard');
    }
  };

  const handleTryDemo = () => {
    enterDemoMode('worker');
    navigate('/tasks/TASK-2026-101');
  };

  return (
    <div className="min-h-screen bg-white text-[#1C2127] font-sans">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-[#E2E5E9]">
        <div className="max-w-[1280px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <Link to="/" className="text-lg font-black tracking-tight text-[#14181D] whitespace-nowrap shrink-0">
            FIELDWISE <span className="text-[#EA580C]">AI</span>
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#464E59]">
            <a href="#how-it-works" className="hover:text-[#14181D] transition-colors whitespace-nowrap shrink-0">
              How It Works
            </a>
            <a href="#challenge-engine" className="hover:text-[#14181D] transition-colors whitespace-nowrap shrink-0">
              Challenge Engine
            </a>
            <a href="#capabilities" className="hover:text-[#14181D] transition-colors whitespace-nowrap shrink-0">
              Capabilities
            </a>
            <a href="#boundaries" className="hover:text-[#14181D] transition-colors whitespace-nowrap shrink-0">
              Safety Boundaries
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleEnterWorkspace}
              className="px-4 py-2 text-xs font-bold text-white bg-[#14181D] rounded-md hover:bg-[#2F353D] transition-colors whitespace-nowrap shrink-0"
            >
              {user ? 'Open Workspace' : 'Sign In'}
            </button>
          </div>
        </div>
      </header>

      {/* Hero Split Section with Interactive 3D Equipment Twin */}
      <section className="border-b border-[#E2E5E9] bg-[#F6F7F8]">
        <div className="max-w-[1280px] mx-auto px-6 py-14 lg:py-20 grid lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-5 fw-enter">
            <p className="text-xs font-mono font-bold text-[#D94E07] tracking-wide mb-4">
              Voice. Vision. Verification. Evidence.
            </p>
            <h1 className="text-[clamp(2.25rem,3.6vw,3.35rem)] leading-[1.07] font-black tracking-tight text-[#14181D] [text-wrap:balance]">
              Turn frontline observations into <span className="text-[#EA580C]">evidence-verified</span> dossiers.
            </h1>
            <p className="mt-5 text-base leading-relaxed text-[#464E59] max-w-[52ch]">
              <strong>FIELDWISE AI</strong> guides industrial field workers through{' '}
              <strong className="text-[#14181D]">approved checklists</strong>, understands{' '}
              <strong className="text-[#14181D]">spoken code-mixed observations</strong> and photos, actively{' '}
              <strong className="text-[#14181D]">challenges unclear or conflicting evidence</strong>, and builds{' '}
              <strong className="text-[#14181D]">expert-review-ready Quality Dossiers</strong>.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={handleTryDemo}
                className="inline-flex items-center gap-2 px-6 py-3.5 text-sm font-bold text-white bg-[#EA580C] rounded-md hover:bg-[#D94E07] transition-all shadow-sm hover:shadow-md whitespace-nowrap"
              >
                <span>Launch Live Inspection Demo</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <Link
                to="/login"
                className="inline-flex items-center px-5 py-3.5 text-sm font-bold text-[#14181D] bg-white border border-[#CFD4DC] rounded-md hover:bg-[#EEF0F2] transition-colors whitespace-nowrap"
              >
                Sign In with Account
              </Link>
            </div>

            <div className="mt-8 pt-6 border-t border-[#E2E5E9] flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#636C78]">
              <span className="font-bold text-[#2F353D]">EY Techathon 7.0 Showcase</span>
              <span aria-hidden="true">·</span>
              <span>Fictional Task Pack <strong className="font-mono">FW-INS-001</strong></span>
              <span aria-hidden="true">·</span>
              <span>Click <strong>Open Door</strong> to inspect interior</span>
            </div>
          </div>

          <div className="lg:col-span-7 fw-enter-delay-1">
            <InspectionPanel3D
              title="Panel FW-402A · Drag to Orbit · Open Door to Inspect"
              heightClass="h-[460px] sm:h-[510px]"
            />
          </div>
        </div>
      </section>

      {/* Value Row (4-col below hero) */}
      <section className="border-b border-[#E2E5E9] bg-white">
        <div className="max-w-[1280px] mx-auto px-6 py-10 grid sm:grid-cols-2 lg:grid-cols-4 gap-8">
          <div className="fw-enter">
            <div className="text-2xl font-mono font-bold text-[#14181D] tabular-nums">5 Stages</div>
            <div className="mt-1 text-sm font-bold text-[#14181D]">Deterministic Checklist</div>
            <p className="mt-1 text-xs text-[#636C78] leading-relaxed">
              <strong>Rule evaluation</strong> stays strictly separate from generative AI extraction.
            </p>
          </div>
          <div className="fw-enter-delay-1">
            <div className="text-2xl font-mono font-bold text-[#14181D] tabular-nums">5 Languages</div>
            <div className="mt-1 text-sm font-bold text-[#14181D]">Code-Mixed Voice Ready</div>
            <p className="mt-1 text-xs text-[#636C78] leading-relaxed">
              Preserves verbatim <strong>English, Tamil, Hindi, Tanglish, and Hinglish</strong> observations.
            </p>
          </div>
          <div className="fw-enter-delay-2">
            <div className="text-2xl font-mono font-bold text-[#14181D] tabular-nums">Zero Silent Fixes</div>
            <div className="mt-1 text-sm font-bold text-[#14181D]">Immutable Evidence Trail</div>
            <p className="mt-1 text-xs text-[#636C78] leading-relaxed">
              Replaced <strong>blurred photos</strong> remain linked in history alongside every retake.
            </p>
          </div>
          <div className="fw-enter-delay-2">
            <div className="text-2xl font-mono font-bold text-[#14181D] tabular-nums">5 Stress Tests</div>
            <div className="mt-1 text-sm font-bold text-[#14181D]">Executable Demo Lab</div>
            <p className="mt-1 text-xs text-[#636C78] leading-relaxed">
              Test noisy speech, blur retakes, missing items, conflicts, and <strong>refusal guardrails</strong>.
            </p>
          </div>
        </div>
      </section>

      {/* Active Evidence Challenge Showcase */}
      <section id="challenge-engine" className="py-20 bg-white border-b border-[#E2E5E9]">
        <div className="max-w-[1280px] mx-auto px-6">
          <div className="grid lg:grid-cols-12 gap-8 items-end mb-10">
            <div className="lg:col-span-7">
              <p className="text-xs font-mono font-bold text-[#D94E07] mb-2">Primary Differentiator</p>
              <h2 className="text-3xl font-black tracking-tight text-[#14181D] [text-wrap:balance]">
                Active Evidence Challenge Engine
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#464E59]">
                Instead of blindly accepting every worker statement, <strong>FIELDWISE AI</strong> validates supporting
                photographs and documents against checklist quality gates. <strong>Insufficient</strong> or{' '}
                <strong>conflicting</strong> evidence stays unresolved until corrected or escalated to an{' '}
                <strong>authorized reviewer</strong>.
              </p>
            </div>
            <div className="lg:col-span-5">
              <div className="rounded-lg overflow-hidden border border-[#E2E5E9]">
                <SafeImage
                  src={DEMO_ASSETS.heroFieldInspection}
                  alt="Frontline field technician inspecting electrical cabinet with rugged tablet"
                  className="w-full h-44 object-cover"
                />
              </div>
            </div>
          </div>

          <div className="grid lg:grid-cols-3 gap-6">
            {/* Step A: Blurred */}
            <div className="fw-card-lift border border-[#E2E5E9] rounded-lg overflow-hidden bg-[#F6F7F8]">
              <SafeImage
                src={DEMO_ASSETS.labelBlurred}
                alt="Blurred industrial nameplate photograph failing clarity check"
                className="w-full h-48 object-cover border-b border-[#E2E5E9]"
              />
              <div className="p-5">
                <div className="flex items-center gap-2 text-xs font-mono font-bold text-[#D94E07] mb-2">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>01. Challenge Raised · UNCLEAR</span>
                </div>
                <h3 className="text-base font-bold text-[#14181D]">Nameplate unreadable</h3>
                <p className="mt-2 text-xs leading-relaxed text-[#464E59]">
                  Worker states the label is visible, but <strong>motion blur and glare</strong> obscure etched ID
                  characters. System refuses to mark <strong>R01 supported</strong> and requests a focused retake while
                  retaining <strong className="font-mono">P-101-1A</strong>.
                </p>
              </div>
            </div>

            {/* Step B: Replacement Clear */}
            <div className="fw-card-lift border border-[#E2E5E9] rounded-lg overflow-hidden bg-[#F6F7F8]">
              <SafeImage
                src={DEMO_ASSETS.labelClear}
                alt="Sharp replacement photograph of steel nameplate MODEL FW-402A"
                className="w-full h-48 object-cover border-b border-[#E2E5E9]"
              />
              <div className="p-5">
                <div className="flex items-center gap-2 text-xs font-mono font-bold text-emerald-700 mb-2">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>02. Retake Verified · SUPPORTED</span>
                </div>
                <h3 className="text-base font-bold text-[#14181D]">Legible replacement linked</h3>
                <p className="mt-2 text-xs leading-relaxed text-[#464E59]">
                  Replacement image <strong className="font-mono">P-101-1B</strong> clearly shows{' '}
                  <strong className="font-mono">MODEL FW-402A</strong> and{' '}
                  <strong className="font-mono">SERIAL IND-88412</strong>. Challenge transitions to{' '}
                  <strong>ADDRESSED</strong> and the dependency graph re-evaluates automatically.
                </p>
              </div>
            </div>

            {/* Step C: Cross-Modal Conflict */}
            <div className="fw-card-lift border border-[#E2E5E9] rounded-lg overflow-hidden bg-[#F6F7F8]">
              <SafeImage
                src={DEMO_ASSETS.indicatorAmber}
                alt="Industrial indicator panel showing unlit power lamp and green running lamp"
                className="w-full h-48 object-cover border-b border-[#E2E5E9]"
              />
              <div className="p-5">
                <div className="flex items-center gap-2 text-xs font-mono font-bold text-red-700 mb-2">
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>03. Conflict Flagged · REVIEW REQUIRED</span>
                </div>
                <h3 className="text-base font-bold text-[#14181D]">Voice vs. image mismatch</h3>
                <p className="mt-2 text-xs leading-relaxed text-[#464E59]">
                  Spoken note describes normal indicator status, yet <strong>POWER ON</strong> appears dark in photo{' '}
                  <strong className="font-mono">P-101-2</strong>. <strong>FIELDWISE AI</strong> refuses to guess which
                  source is correct and <strong>escalates for human review</strong>.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="py-20 bg-[#F6F7F8] border-b border-[#E2E5E9]">
        <div className="max-w-[1280px] mx-auto px-6">
          <h2 className="text-3xl font-black tracking-tight text-[#14181D]">
            How the <span className="text-[#EA580C]">verification loop</span> works
          </h2>
          <div className="mt-10 grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              {
                num: '01.',
                title: 'Load Approved Task Pack',
                desc: 'Lock exact checklist rules and version (FW-INS-001 v1.2.0) before the session begins.',
              },
              {
                num: '02.',
                title: 'Capture Voice & Media',
                desc: 'Workers speak in English, Tamil, Hindi, or code-mixed phrasing and upload photos or PDFs.',
              },
              {
                num: '03.',
                title: 'Challenge & Compare',
                desc: 'Vision quality checks and deterministic rules flag missing, blurred, or contradictory evidence.',
              },
              {
                num: '04.',
                title: 'Generate Quality Dossier',
                desc: 'Produce a traceable PDF documenting observations, history, uncertainty, and review items.',
              },
            ].map((step) => (
              <div key={step.num} className="fw-card-lift bg-white border border-[#E2E5E9] rounded-lg p-6">
                <div className="text-sm font-mono font-bold text-[#EA580C]">{step.num}</div>
                <h3 className="mt-2 text-base font-bold text-[#14181D]">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#464E59]">{step.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Core AI Capabilities */}
      <section id="capabilities" className="py-20 bg-white border-b border-[#E2E5E9]">
        <div className="max-w-[1280px] mx-auto px-6">
          <h2 className="text-3xl font-black tracking-tight text-[#14181D]">Separated multimodal architecture</h2>
          <p className="mt-3 text-sm text-[#464E59] max-w-2xl">
            <strong>Speech transcription</strong>, <strong>vision quality inspection</strong>,{' '}
            <strong>cross-modal contradiction checks</strong>, and <strong>deterministic rule validation</strong>{' '}
            operate as independent services so every outcome can be audited and explained.
          </p>

          <div className="mt-10 grid md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-10">
            {[
              {
                icon: Mic,
                title: 'Code-Mixed Voice Intelligence',
                desc: 'Real microphone recording preserving original transcripts and flagging uncertain technical terminology before confirmation.',
              },
              {
                icon: Camera,
                title: 'Visual Clarity & Relevance Check',
                desc: 'Evaluates blur, lighting glare, visibility, and target relevance across uploaded photos and PDF documents.',
              },
              {
                icon: GitBranch,
                title: 'Interactive Evidence Graph',
                desc: 'Traces every checklist requirement through spoken records, active and superseded evidence, challenges, and outcomes.',
              },
              {
                icon: AlertTriangle,
                title: 'Uncertainty & Confidence Ledger',
                desc: 'Separates what the worker reported, what the system extracted, what evidence supports, and what remains unknown.',
              },
              {
                icon: FileCheck2,
                title: 'Downloadable Quality Dossier PDF',
                desc: 'Structured PDF report carrying exact task-pack versions, immutable photo history, and mandatory disclaimers.',
              },
              {
                icon: ShieldAlert,
                title: 'Role-Gated Reviewer Workspace',
                desc: 'Restricts challenge resolution, review comments, and task-pack versioning strictly to authorized roles.',
              },
            ].map((cap) => {
              const Icon = cap.icon;
              return (
                <div key={cap.title} className="pt-5 border-t border-[#E2E5E9]">
                  <Icon className="w-5 h-5 text-[#EA580C] mb-3" />
                  <h3 className="text-base font-bold text-[#14181D]">{cap.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#464E59]">{cap.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Dark Graphite Trust & Safety Boundaries Section */}
      <section id="boundaries" className="py-20 bg-[#14181D] text-slate-200">
        <div className="max-w-[1280px] mx-auto px-6 grid lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-5">
            <p className="text-xs font-mono font-bold text-[#EA580C] mb-2">Trust & Safety Boundaries</p>
            <h2 className="text-3xl font-black tracking-tight text-white [text-wrap:balance]">
              Evidence verification, <span className="text-[#EA580C]">never</span> engineering certification.
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-slate-300">
              <strong>FIELDWISE AI</strong> is strictly a checklist-based evidence collection assistant using clearly
              labelled fictional demonstration rules. It <strong>escalates ambiguity to humans</strong> and refuses
              out-of-authority safety claims.
            </p>
            <div className="mt-8">
              <button
                type="button"
                onClick={() => {
                  enterDemoMode('worker');
                  navigate('/demo-lab');
                }}
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-bold text-white bg-[#EA580C] rounded-md hover:bg-[#D94E07] transition-colors"
              >
                <span>Open Demo Stress-Test Lab</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 grid sm:grid-cols-2 gap-6">
            <div className="bg-[#1E2329] border border-white/10 rounded-lg p-6">
              <h3 className="text-sm font-bold text-white">What FIELDWISE AI does</h3>
              <ul className="mt-3 space-y-2.5 text-xs leading-relaxed text-slate-300">
                <li>Checks <strong>completeness</strong> of mandatory observations and uploaded media.</li>
                <li>Flags <strong>blurred, glared, or missing</strong> evidence for retake.</li>
                <li>Surfaces potential <strong>voice-vs-image contradictions</strong> without guessing.</li>
                <li>Prepares <strong>structured PDF dossiers</strong> for authorized human review.</li>
              </ul>
            </div>

            <div className="bg-[#1E2329] border border-white/10 rounded-lg p-6">
              <h3 className="text-sm font-bold text-white">What FIELDWISE AI never does</h3>
              <ul className="mt-3 space-y-2.5 text-xs leading-relaxed text-slate-300">
                <li><strong>Never certifies</strong> equipment as safe, compliant, approved, or defect-free.</li>
                <li><strong>Never promotes</strong> WORKER_REPORTED claims to SUPPORTED without evidence.</li>
                <li><strong>Never silently overwrites</strong> blurred or replaced photographs.</li>
                <li><strong>Never invents</strong> numerical confidence scores or engineering standards.</li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="bg-[#0D1014] text-slate-400 border-t border-white/10 py-8">
        <div className="max-w-[1280px] mx-auto px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs">
          <div>
            <span className="font-bold text-white">FIELDWISE AI</span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span>EY Techathon 7.0 Demonstration Application</span>
          </div>
          <div className="flex items-center gap-5">
            <Link to="/login" className="font-bold hover:text-white transition-colors">Sign In</Link>
            <Link to="/demo-lab" onClick={() => enterDemoMode('worker')} className="font-bold hover:text-white transition-colors">
              Stress-Test Lab
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
