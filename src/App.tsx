import { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { Toaster } from 'sonner';
import { AppLayout } from './components/layout/AppLayout';
import Dashboard from './pages/Dashboard';

const Profile = lazy(() => import('./pages/Profile'));
const ResumeBuilder = lazy(() => import('./pages/ResumeBuilder'));
const History = lazy(() => import('./pages/History'));
const Ats = lazy(() => import('./pages/Ats'));
const Settings = lazy(() => import('./pages/Settings'));
const InterviewChat = lazy(() => import('./pages/InterviewChat'));
const Onboarding = lazy(() => import('./pages/Onboarding'));
const Jobs = lazy(() => import('./pages/Jobs'));
const OnDeviceEval = lazy(() => import('./pages/OnDeviceEval'));

export default function App() {
  return (
    <BrowserRouter>
      <Toaster richColors position="bottom-right" toastOptions={{ className: "!bg-popover !text-popover-foreground !border-border backdrop-blur-md" }} />
      <AppLayout>
        <Suspense fallback={<div className="p-6 text-sm text-neutral-500">Loading</div>}>
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/welcome" element={<Onboarding />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/builder" element={<ResumeBuilder />} />
            <Route path="/chat" element={<InterviewChat />} />
            <Route path="/jobs" element={<Jobs />} />
            {import.meta.env.DEV && <Route path="/ondevice-eval" element={<OnDeviceEval />} />}
            <Route path="/ats" element={<Ats />} />
            <Route path="/history" element={<History />} />
            <Route path="/settings/:section?" element={<Settings />} />
          </Routes>
        </Suspense>
      </AppLayout>
    </BrowserRouter>
  );
}
