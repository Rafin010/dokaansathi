import React from 'react';
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import { AppProvider } from './contexts/AppContext';
import { PageLayout } from './components/AppShell';
import { GlassButton, GlassCard } from './components/ui/GlassUI';
import { LandingPage } from './pages/LandingPage';
import { WorkspacePage } from './pages/WorkspacePage';
import { DemoAdminPage, DemoUserPage } from './pages/DemoEntryPages';
import { AdminPage } from './pages/AdminPage';
import { DataPage } from './pages/DataPage';
import { SecurityPage } from './pages/SecurityPage';
import { ArchitecturePage } from './pages/ArchitecturePage';
import { PresentationPage } from './pages/PresentationPage';
import { PitchDeckPage } from './pages/PitchDeckPage';
import { AuditPage } from './pages/AuditPage';
import { PromptPage } from './pages/PromptPage';
import { DocsPage } from './pages/DocsPage';

const NotFoundPage: React.FC = () => (
  <PageLayout title="Page Not Found">
    <GlassCard strong className="space-y-4">
      <h1 className="text-2xl font-extrabold text-[#17251E]">Page Not Found</h1>
      <p className="text-sm text-[#5B6B62]">
        Use the Judge Hub bar above to navigate directly to any of the 13 DokaanSathi routes.
      </p>
      <Link to="/">
        <GlassButton variant="primary">Back to Landing</GlassButton>
      </Link>
    </GlassCard>
  </PageLayout>
);

export const App: React.FC = () => (
  <AppProvider>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/app" element={<WorkspacePage />} />
        <Route path="/demo-user" element={<DemoUserPage />} />
        <Route path="/demo-admin" element={<DemoAdminPage />} />
        <Route path="/admin" element={<AdminPage />} />
        <Route path="/data" element={<DataPage />} />
        <Route path="/security" element={<SecurityPage />} />
        <Route path="/architecture" element={<ArchitecturePage />} />
        <Route path="/presentation" element={<PresentationPage />} />
        <Route path="/pitchdeck" element={<PitchDeckPage />} />
        <Route path="/audit" element={<AuditPage />} />
        <Route path="/prompt" element={<PromptPage />} />
        <Route path="/docs" element={<DocsPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </BrowserRouter>
  </AppProvider>
);

export default App;
