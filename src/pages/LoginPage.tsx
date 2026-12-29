import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, FlaskConical, ShieldCheck } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import type { UserRole } from '../shared/types.ts';

export function LoginPage() {
  const { signInWithGoogle, enterDemoMode } = useApp();
  const navigate = useNavigate();
  const [selectedRole, setSelectedRole] = useState<UserRole>('worker');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleGoogleSignIn = async () => {
    setError('');
    setLoading(true);
    try {
      await signInWithGoogle();
      navigate('/dashboard');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Google sign-in could not be completed. You can also continue in Demonstration Mode below.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleDemoEnter = () => {
    enterDemoMode(selectedRole);
    navigate(selectedRole === 'reviewer' ? '/review' : '/dashboard');
  };

  return (
    <div className="min-h-screen bg-[#F6F7F8] flex flex-col">
      <header className="bg-white border-b border-[#E2E5E9] px-6 h-16 flex items-center justify-between">
        <Link to="/" className="text-base font-bold tracking-tight text-[#14181D]">
          FIELDWISE AI
        </Link>
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#464E59] hover:text-[#14181D]"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Overview</span>
        </Link>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-4xl w-full grid md:grid-cols-2 bg-white border border-[#E2E5E9] rounded-lg overflow-hidden">
          {/* Live Account Auth */}
          <div className="p-8 flex flex-col justify-between border-b md:border-b-0 md:border-r border-[#E2E5E9]">
            <div>
              <p className="text-xs font-mono text-[#636C78]">Authenticated Workspace</p>
              <h1 className="mt-2 text-2xl font-bold text-[#14181D]">Sign in to FIELDWISE AI</h1>
              <p className="mt-2 text-sm text-[#464E59] leading-relaxed">
                Use your Google account to save live field inspection tasks, dossiers, and role-based audit records to
                your persistent workspace.
              </p>

              {error && (
                <div className="mt-4 p-3 rounded border border-red-200 bg-red-50 text-xs text-red-800">
                  {error}
                </div>
              )}

              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={loading}
                className="mt-6 w-full flex items-center justify-center gap-3 px-4 py-3 text-sm font-medium text-white bg-[#14181D] rounded-md hover:bg-[#2F353D] disabled:opacity-60 transition-colors"
              >
                <ShieldCheck className="w-4 h-4 text-[#EA580C]" />
                <span>{loading ? 'Signing in…' : 'Continue with Google'}</span>
              </button>
            </div>

            <p className="mt-8 text-[11px] text-[#636C78] leading-relaxed">
              This platform collects and verifies checklist evidence only. It does not issue professional engineering,
              safety, or regulatory certification.
            </p>
          </div>

          {/* Accessible Demonstration Mode */}
          <div className="p-8 bg-[#FAFAFB] flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 text-xs font-mono text-[#D94E07]">
                <FlaskConical className="w-3.5 h-3.5" />
                <span>Accessible Demonstration Mode</span>
              </div>
              <h2 className="mt-2 text-xl font-bold text-[#14181D]">Explore preloaded scenario</h2>
              <p className="mt-2 text-sm text-[#464E59] leading-relaxed">
                Launch with fictional worker profiles, sample industrial photographs, code-mixed transcripts, and all 5
                executable stress tests. Demo records are clearly marked <span className="font-mono">SIMULATED</span>.
              </p>

              <div className="mt-6">
                <label htmlFor="role-picker" className="block text-xs font-medium text-[#2F353D] mb-2">
                  Select initial role perspective
                </label>
                <div className="grid grid-cols-2 gap-2" id="role-picker">
                  {(
                    [
                      ['worker', 'Frontline Worker'],
                      ['supervisor', 'Supervisor'],
                      ['reviewer', 'Expert Reviewer'],
                      ['admin', 'Administrator'],
                    ] as Array<[UserRole, string]>
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setSelectedRole(val)}
                      className={`px-3 py-2 text-xs font-medium rounded-md border transition-colors text-left ${
                        selectedRole === val
                          ? 'bg-[#FFF7ED] border-[#EA580C] text-[#9A3412]'
                          : 'bg-white border-[#E2E5E9] text-[#464E59] hover:border-[#CFD4DC]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleDemoEnter}
              className="mt-6 w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-medium text-white bg-[#EA580C] rounded-md hover:bg-[#D94E07] transition-colors"
            >
              <span>Enter Demo Mode</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
