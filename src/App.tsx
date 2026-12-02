import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { Toaster } from 'sonner';
import { AppLayout } from './components/layout/AppLayout';
import Dashboard from './pages/Dashboard';
import Profile from './pages/Profile';
import ResumeBuilder from './pages/ResumeBuilder';
import History from './pages/History';
import Ats from './pages/Ats';
import Settings from './pages/Settings';
import InterviewChat from './pages/InterviewChat';
import Onboarding from './pages/Onboarding';
import Jobs from './pages/Jobs';
import OnDeviceEval from './pages/OnDeviceEval';

export default function App() {
  return (
    <BrowserRouter>
      <Toaster richColors position="bottom-right" toastOptions={{ className: "!bg-popover !text-popover-foreground !border-border backdrop-blur-md" }} />
      <AppLayout>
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
      </AppLayout>
    </BrowserRouter>
  );
}
