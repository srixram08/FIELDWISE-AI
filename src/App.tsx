import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { AppProvider, useApp } from './context/AppContext.tsx';
import { AnalyticsPage } from './pages/AnalyticsPage.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { DemoLabPage } from './pages/DemoLabPage.tsx';
import { DossierDetailPage } from './pages/DossierDetailPage.tsx';
import { DossiersPage } from './pages/DossiersPage.tsx';
import { EvidenceGraphPage } from './pages/EvidenceGraphPage.tsx';
import { EvidencePage } from './pages/EvidencePage.tsx';
import { LandingPage } from './pages/LandingPage.tsx';
import { LoginPage } from './pages/LoginPage.tsx';
import { ReviewWorkspacePage } from './pages/ReviewWorkspacePage.tsx';
import { SettingsPage } from './pages/SettingsPage.tsx';
import { TaskPacksPage } from './pages/TaskPacksPage.tsx';
import { TaskWorkspacePage } from './pages/TaskWorkspacePage.tsx';
import { TasksPage } from './pages/TasksPage.tsx';

function WorkspaceGate({ children }: { children: React.ReactNode }) {
  const { user, authReady } = useApp();
  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F6F7F8] text-sm text-[#464E59]">
        Loading FIELDWISE AI workspace…
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<LoginPage />} />

            <Route path="/dashboard" element={<WorkspaceGate><DashboardPage /></WorkspaceGate>} />
            <Route path="/tasks" element={<WorkspaceGate><TasksPage /></WorkspaceGate>} />
            <Route path="/tasks/:id" element={<WorkspaceGate><TaskWorkspacePage /></WorkspaceGate>} />
            <Route path="/evidence" element={<WorkspaceGate><EvidencePage /></WorkspaceGate>} />
            <Route path="/evidence-graph/:taskId" element={<WorkspaceGate><EvidenceGraphPage /></WorkspaceGate>} />
            <Route path="/dossiers" element={<WorkspaceGate><DossiersPage /></WorkspaceGate>} />
            <Route path="/dossiers/:id" element={<WorkspaceGate><DossierDetailPage /></WorkspaceGate>} />
            <Route path="/review" element={<WorkspaceGate><ReviewWorkspacePage /></WorkspaceGate>} />
            <Route path="/task-packs" element={<WorkspaceGate><TaskPacksPage /></WorkspaceGate>} />
            <Route path="/analytics" element={<WorkspaceGate><AnalyticsPage /></WorkspaceGate>} />
            <Route path="/demo-lab" element={<WorkspaceGate><DemoLabPage /></WorkspaceGate>} />
            <Route path="/settings" element={<WorkspaceGate><SettingsPage /></WorkspaceGate>} />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AppProvider>
    </ErrorBoundary>
  );
}
