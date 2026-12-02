import { useEffect } from 'react';
import { useStore } from '../store/useStore';
import { Link, useNavigate } from 'react-router-dom';
import { Omnibox } from '../components/omnibox/Omnibox';
import { getSetting } from '../lib/storageGuard';
import { User, Briefcase, GraduationCap, Code, PenTool, ExternalLink } from 'lucide-react';
import { useAllJobEvents, useJobs } from '../lib/jobs/useJobs';
import { getReminderDays, getStages } from '../lib/jobs/stages';
import { todayRows } from '../lib/jobs/stats';

export default function Dashboard() {
  const { profile, resumes, preferences } = useStore();
  const { personalInfo, experience, projects, education, skills } = profile;
  const greetName = preferences.displayName || personalInfo.name;
  const navigate = useNavigate();
  const isEmpty = !personalInfo.name && experience.length + projects.length + education.length + skills.length === 0;
  const jobs = useJobs();
  const events = useAllJobEvents();
  const todayItems = todayRows(jobs, events, {
    terminal: getStages().filter((s) => s.terminal).map((s) => s.id),
    reminderDays: getReminderDays(),
  });

  // First run: an empty vault that never finished or skipped setup goes to the guided setup.
  useEffect(() => {
    if (!isEmpty) return;
    let cancelled = false;
    void getSetting<string | null>('onboardedAt', null).then((done) => {
      if (!done && !cancelled) navigate('/welcome', { replace: true });
    });
    return () => { cancelled = true; };
  }, [isEmpty, navigate]);

  return (
    <div className="p-8 max-w-5xl mx-auto">
      <header className="mb-10">
        <h1 className="text-3xl font-bold tracking-tight mb-2">{greetName ? `Welcome back, ${greetName}` : 'Welcome back'}</h1>
        <p className="text-muted-foreground">Here is a snapshot of your local career vault.</p>
      </header>

      <div className="mb-10">
        <Omnibox />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-10">
        <StatCard icon={<Briefcase />} title="Experiences" value={experience.length} to="/profile?section=experience" />
        <StatCard icon={<Code />} title="Projects" value={projects.length} to="/profile?section=projects" />
        <StatCard icon={<GraduationCap />} title="Education" value={education.length} to="/profile?section=education" />
        <StatCard icon={<PenTool />} title="Skill Groups" value={skills.length} to="/profile?section=skills" />
        <StatCard icon={<User />} title="Profile Completeness" value={calculateCompleteness(profile)} to="/profile" />
        <div className="bg-card border border-border rounded-xl p-6 flex flex-col justify-between shadow-sm">
          <div>
            <div className="text-sm font-medium text-muted-foreground mb-1 flex items-center gap-2">
              <ExternalLink size={16} /> Generated Resumes
            </div>
            <div className="text-4xl font-light">{resumes.length}</div>
          </div>
          <Link to="/history" className="text-sm text-primary hover:text-primary/80 hover:underline mt-4">View History &rarr;</Link>
        </div>
      </div>

      {todayItems.length > 0 && (
        <section className="bg-card border border-border p-8 rounded-xl shadow-sm mb-10">
          <h2 className="text-xl font-semibold mb-4">Today</h2>
          <ul className="divide-y divide-border">
            {todayItems.map(({ job, reason }) => (
              <li key={job.id}>
                <Link to="/jobs" className="flex items-center justify-between gap-4 py-3 text-sm hover:text-primary transition-colors">
                  <span className="truncate">
                    {job.company} <span className="text-muted-foreground">{job.role}</span>
                  </span>
                  <span className="text-muted-foreground whitespace-nowrap">{reason}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="bg-card border border-border p-8 rounded-xl shadow-sm">
        <h2 className="text-xl font-semibold mb-4">Quick Generator</h2>
        <p className="text-muted-foreground mb-6">Need a resume right now? Jump straight to the builder to paste a job description and leverage AI.</p>
        <Link to="/builder" className="inline-flex items-center px-4 py-2 bg-primary text-primary-foreground text-sm font-medium rounded-md hover:bg-primary/90 transition-colors">
          Start Resume Builder
        </Link>
      </div>
    </div>
  );
}

function StatCard({ icon, title, value, to }: { icon: React.ReactNode, title: string, value: number | string, to: string }) {
  return (
    <Link to={to} className="bg-card border border-border rounded-xl p-6 flex flex-col justify-between hover:border-ring transition-colors shadow-sm block group">
      <div>
        <div className="text-sm font-medium text-muted-foreground mb-1 flex items-center gap-2">
          <span className="group-hover:text-foreground transition-colors">{icon}</span> {title}
        </div>
        <div className="text-4xl font-light">{value}</div>
      </div>
      <div className="text-sm text-muted-foreground mt-4 group-hover:text-foreground transition-colors">Manage &rarr;</div>
    </Link>
  );
}

function calculateCompleteness(profile: any) {
  let score = 0;
  if (profile.personalInfo.name) score += 20;
  if (profile.personalInfo.email) score += 10;
  if (profile.experience.length > 0) score += 30;
  if (profile.projects.length > 0) score += 20;
  if (profile.education.length > 0) score += 10;
  if (profile.skills.length > 0) score += 10;
  return `${score}%`;
}
