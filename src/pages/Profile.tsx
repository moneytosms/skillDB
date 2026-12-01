import { useState } from 'react';
import { useStore, type Bullet } from '../store/useStore';
import { textToBullets } from '../lib/profile';
import { Plus, Trash2, Edit2, Check, X, Calendar, ArrowUp, ArrowDown } from 'lucide-react';
import { format } from 'date-fns';
import { MagicImport } from '../components/profile/MagicImport';

export default function Profile() {
  const [activeTab, setActiveTab] = useState('magic');

  const tabs = [
    { id: 'magic', label: 'Magic Import' },
    { id: 'personal', label: 'Personal Info' },
    { id: 'experience', label: 'Experience' },
    { id: 'projects', label: 'Projects' },
    { id: 'education', label: 'Education' },
    { id: 'skills', label: 'Skills' },
    { id: 'misc', label: 'Miscellaneous' },
  ];

  return (
    <div className="p-8 max-w-5xl mx-auto flex flex-col md:flex-row gap-8">
      {/* Sidebar Nav */}
      <div className="w-full md:w-64 shrink-0">
        <h1 className="text-3xl font-bold tracking-tight mb-6">Profile</h1>
        <div className="flex flex-row md:flex-col gap-1 overflow-x-auto pb-4 md:pb-0 font-medium">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2.5 text-left rounded-md whitespace-nowrap transition-colors ${
                activeTab === tab.id
                  ? 'bg-accent text-accent-foreground'
                  : 'text-muted-foreground hover:bg-accent'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 bg-card border border-border rounded-xl shadow-sm overflow-hidden min-h-[500px]">
        {activeTab === 'magic' && <MagicImport />}
        {activeTab === 'personal' && <PersonalInfoForm />}
        {activeTab === 'experience' && <ExperienceManager />}
        {activeTab === 'projects' && <ProjectManager />}
        {activeTab === 'education' && <EducationManager />}
        {activeTab === 'skills' && <SkillManager />}
        {activeTab === 'misc' && <MiscManager />}
      </div>
    </div>
  );
}

function PersonalInfoForm() {
  const { profile, updatePersonalInfo } = useStore();
  const [info, setInfo] = useState(profile.personalInfo);
  const [saved, setSaved] = useState(false);

  const handleSave = () => {
    updatePersonalInfo(info);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="p-6">
      <h2 className="text-xl font-semibold mb-6">Personal Information</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
        <div>
          <label className="block text-sm font-medium mb-1">Full Name</label>
          <input type="text" value={info.name} onChange={e => setInfo({...info, name: e.target.value})} className="w-full bg-card border border-input rounded-md p-2 focus:ring-2 focus-visible:ring-ring focus:outline-none" />
        </div>
        <div>
          <label className="block text-sm font-medium mb-1">Job Title / Headline</label>
          <input type="text" value={info.summary} onChange={e => setInfo({...info, summary: e.target.value})} className="w-full bg-card border border-input rounded-md p-2 focus:ring-2 focus-visible:ring-ring focus:outline-none" placeholder="e.g. Senior Software Engineer" />
        </div>
        <div>
          <label className="block text-sm font-medium mb-1">Email</label>
          <input type="email" value={info.email} onChange={e => setInfo({...info, email: e.target.value})} className="w-full bg-card border border-input rounded-md p-2 focus:ring-2 focus-visible:ring-ring focus:outline-none" />
        </div>
        <div>
          <label className="block text-sm font-medium mb-1">Phone</label>
          <input type="tel" value={info.phone} onChange={e => setInfo({...info, phone: e.target.value})} className="w-full bg-card border border-input rounded-md p-2 focus:ring-2 focus-visible:ring-ring focus:outline-none" />
        </div>
        <div>
          <label className="block text-sm font-medium mb-1">Location</label>
          <input type="text" value={info.location} onChange={e => setInfo({...info, location: e.target.value})} className="w-full bg-card border border-input rounded-md p-2 focus:ring-2 focus-visible:ring-ring focus:outline-none" placeholder="City, Country" />
        </div>
        <div>
          <label className="block text-sm font-medium mb-1">Website</label>
          <input type="url" value={info.website} onChange={e => setInfo({...info, website: e.target.value})} className="w-full bg-card border border-input rounded-md p-2 focus:ring-2 focus-visible:ring-ring focus:outline-none" />
        </div>
        <div>
          <label className="block text-sm font-medium mb-1">LinkedIn</label>
          <input type="url" value={info.linkedin} onChange={e => setInfo({...info, linkedin: e.target.value})} className="w-full bg-card border border-input rounded-md p-2 focus:ring-2 focus-visible:ring-ring focus:outline-none" />
        </div>
        <div>
          <label className="block text-sm font-medium mb-1">GitHub</label>
          <input type="url" value={info.github} onChange={e => setInfo({...info, github: e.target.value})} className="w-full bg-card border border-input rounded-md p-2 focus:ring-2 focus-visible:ring-ring focus:outline-none" />
        </div>
        <div>
          <label className="block text-sm font-medium mb-1">LeetCode</label>
          <input type="url" value={info.leetcode} onChange={e => setInfo({...info, leetcode: e.target.value})} className="w-full bg-card border border-input rounded-md p-2 focus:ring-2 focus-visible:ring-ring focus:outline-none" />
        </div>
        <div>
          <label className="block text-sm font-medium mb-1">Codeforces</label>
          <input type="url" value={info.codeforces} onChange={e => setInfo({...info, codeforces: e.target.value})} className="w-full bg-card border border-input rounded-md p-2 focus:ring-2 focus-visible:ring-ring focus:outline-none" />
        </div>
      </div>
      <div className="flex justify-end border-t border-border pt-4">
        <button onClick={handleSave} className="flex items-center gap-2 bg-primary text-primary-foreground px-6 py-2 rounded-md hover:bg-primary/90 transition-colors font-medium">
          {saved ? <><Check size={16} /> Saved</> : 'Save Info'}
        </button>
      </div>
    </div>
  );
}

// Simple implementations for others to fit in a single file
function ExperienceManager() {
  const { profile, addExperience, updateExperience, deleteExperience, moveExperience } = useStore();
  const [isAdding, setIsAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({ company: '', role: '', startDate: '', endDate: '', current: false, description: '' });

  const handleAdd = () => {
    const { description, ...rest } = form;
    const exp = { ...rest, bullets: textToBullets(description) };
    if (editingId) {
      updateExperience(editingId, exp);
    } else {
      addExperience(exp);
    }
    setIsAdding(false);
    setEditingId(null);
    setForm({ company: '', role: '', startDate: '', endDate: '', current: false, description: '' });
  };

  const handleEdit = (exp: any) => {
    setForm({
      company: exp.company || '',
      role: exp.role || '',
      startDate: exp.startDate || '',
      endDate: exp.endDate || '',
      current: exp.current || false,
      description: (exp.bullets ?? []).map((b: Bullet) => `- ${b.text}`).join('\n')
    });
    setEditingId(exp.id);
    setIsAdding(true);
  };

  const handleCancel = () => {
    setIsAdding(false);
    setEditingId(null);
    setForm({ company: '', role: '', startDate: '', endDate: '', current: false, description: '' });
  };

  return (
    <div className="flex flex-col h-full">
      <div className="p-6 border-b border-border flex justify-between items-center bg-card sticky top-0 z-10">
        <h2 className="text-xl font-semibold">Experience</h2>
        <button onClick={isAdding ? handleCancel : () => setIsAdding(true)} className="flex items-center gap-1 text-sm bg-muted hover:bg-accent px-3 py-1.5 rounded-md font-medium text-foreground">
          {isAdding ? <X size={16} /> : <Plus size={16} />} {isAdding ? 'Cancel' : 'Add New'}
        </button>
      </div>
      
      <div className="p-6 flex-1 overflow-y-auto bg-muted/30 dark:bg-transparent">
        {isAdding && (
          <div className="bg-card border text-sm border-border p-5 rounded-lg mb-6 shadow-sm">
             <div className="grid grid-cols-2 gap-4 mb-4">
              <div><label className="block text-xs font-medium mb-1">Company</label><input value={form.company} onChange={e=>setForm({...form, company: e.target.value})} className="w-full border border-input bg-card rounded p-2" /></div>
              <div><label className="block text-xs font-medium mb-1">Role</label><input value={form.role} onChange={e=>setForm({...form, role: e.target.value})} className="w-full border border-input bg-card rounded p-2" /></div>
              <div><label className="block text-xs font-medium mb-1">Start Date</label><input type="month" value={form.startDate} onChange={e=>setForm({...form, startDate: e.target.value})} className="w-full border border-input bg-card rounded p-2" /></div>
              <div>
                <label className="block text-xs font-medium mb-1">End Date</label>
                <div className="flex gap-2 items-center">
                  <input type="month" disabled={form.current} value={form.endDate} onChange={e=>setForm({...form, endDate: e.target.value})} className="w-full border border-input bg-card rounded p-2 disabled:opacity-50" />
                  <label className="flex items-center gap-1 whitespace-nowrap"><input type="checkbox" checked={form.current} onChange={e=>setForm({...form, current: e.target.checked})} /> Current</label>
                </div>
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium mb-1">Description (Bullets, Markdown supported)</label>
                <textarea rows={4} value={form.description} onChange={e=>setForm({...form, description: e.target.value})} className="w-full border border-input bg-card rounded p-2 font-mono text-sm" placeholder="- Built scalable APIs using Node.js..." />
              </div>
            </div>
            <button onClick={handleAdd} className="bg-primary text-primary-foreground px-4 py-2 rounded text-sm w-full font-medium hover:bg-primary/90">{editingId ? 'Update Experience' : 'Save Experience'}</button>
          </div>
        )}

        <div className="space-y-4">
          {profile.experience.map(exp => (
            <div key={exp.id} className="bg-card border border-border p-5 rounded-lg flex flex-col shadow-sm">
              <div className="flex justify-between">
                <div>
                  <h3 className="font-semibold text-lg">{exp.role} <span className="text-muted-foreground font-normal">at</span> {exp.company}</h3>
                  <div className="text-sm text-muted-foreground font-mono flex items-center gap-1 mt-1"><Calendar size={14} /> {formatDate(exp.startDate)} - {exp.current ? 'Present' : formatDate(exp.endDate)}</div>
                </div>
                <div className="flex flex-col gap-2">
                  <div className="flex bg-muted rounded-md overflow-hidden">
                    <button onClick={() => moveExperience(exp.id, 'up')} className="p-2 hover:bg-accent text-muted-foreground transition-colors border-r border-border"><ArrowUp size={14} /></button>
                    <button onClick={() => moveExperience(exp.id, 'down')} className="p-2 hover:bg-accent text-muted-foreground transition-colors"><ArrowDown size={14} /></button>
                  </div>
                  <div className="flex gap-2 justify-end">
                    <button onClick={() => handleEdit(exp)} className="text-primary hover:bg-accent p-2 rounded-md transition-colors"><Edit2 size={16} /></button>
                    <button onClick={() => deleteExperience(exp.id)} className="text-destructive hover:bg-destructive/10 p-2 rounded-md transition-colors"><Trash2 size={16} /></button>
                  </div>
                </div>
              </div>
              {exp.bullets.length > 0 && (
                <ul className="mt-4 text-sm text-foreground list-disc pl-5 space-y-1">
                  {exp.bullets.map((b) => <li key={b.id}>{b.text}</li>)}
                </ul>
              )}
            </div>
          ))}
          {profile.experience.length === 0 && !isAdding && (
            <div className="text-center text-muted-foreground p-8 border-2 border-dashed rounded-lg border-border">No experience added yet.</div>
          )}
        </div>
      </div>
    </div>
  );
}

function formatDate(dateString: string) {
  if (!dateString) return '';
  try {
    return format(new Date(dateString), 'MMM yyyy');
  } catch(e) { return dateString; }
}

function ProjectManager() {
  const { profile, addProject, updateProject, deleteProject, moveProject } = useStore();
  const [isAdding, setIsAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({ name: '', description: '', link: '', technologies: '' });

  const handleAdd = () => {
    const projectData = { ...form, technologies: form.technologies.split(',').map(s=>s.trim()).filter(Boolean) };
    if (editingId) {
      updateProject(editingId, projectData);
    } else {
      addProject(projectData);
    }
    setIsAdding(false);
    setEditingId(null);
    setForm({ name: '', description: '', link: '', technologies: '' });
  };

  const handleEdit = (proj: any) => {
    setForm({
      name: proj.name || '',
      description: proj.description || '',
      link: proj.link || '',
      technologies: (proj.technologies || []).join(', ')
    });
    setEditingId(proj.id);
    setIsAdding(true);
  };

  const handleCancel = () => {
    setIsAdding(false);
    setEditingId(null);
    setForm({ name: '', description: '', link: '', technologies: '' });
  };

  return (
    <div className="flex flex-col h-full">
      <div className="p-6 border-b border-border flex justify-between items-center bg-card sticky top-0 z-10">
        <h2 className="text-xl font-semibold">Projects</h2>
        <button onClick={isAdding ? handleCancel : () => setIsAdding(true)} className="flex items-center gap-1 text-sm bg-muted hover:bg-accent px-3 py-1.5 rounded-md font-medium text-foreground">
          {isAdding ? <X size={16} /> : <Plus size={16} />} {isAdding ? 'Cancel' : 'Add New'}
        </button>
      </div>
      
      <div className="p-6 flex-1 overflow-y-auto bg-muted/30 dark:bg-transparent">
        {isAdding && (
          <div className="bg-card border text-sm border-border p-5 rounded-lg mb-6 shadow-sm">
             <div className="space-y-4 mb-4">
              <div><label className="block text-xs font-medium mb-1">Project Name</label><input value={form.name} onChange={e=>setForm({...form, name: e.target.value})} className="w-full border border-input bg-card rounded p-2" /></div>
              <div><label className="block text-xs font-medium mb-1">Link (Optional)</label><input value={form.link} onChange={e=>setForm({...form, link: e.target.value})} className="w-full border border-input bg-card rounded p-2" /></div>
              <div><label className="block text-xs font-medium mb-1">Technologies (comma separated)</label><input value={form.technologies} onChange={e=>setForm({...form, technologies: e.target.value})} className="w-full border border-input bg-card rounded p-2 font-mono text-xs" placeholder="React, Node.js, Python..." /></div>
              <div>
                <label className="block text-xs font-medium mb-1">Description</label>
                <textarea rows={3} value={form.description} onChange={e=>setForm({...form, description: e.target.value})} className="w-full border border-input bg-card rounded p-2 text-sm" placeholder="What does this project do?" />
              </div>
            </div>
            <button onClick={handleAdd} className="bg-primary text-primary-foreground px-4 py-2 rounded text-sm w-full font-medium hover:bg-primary/90">{editingId ? 'Update Project' : 'Save Project'}</button>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4">
          {profile.projects.map(proj => (
            <div key={proj.id} className="bg-card border border-border p-5 rounded-lg flex flex-col shadow-sm">
              <div className="flex justify-between items-start">
                <div>
                  <h3 className="font-semibold text-lg">{proj.name}</h3>
                  {proj.link && <a href={proj.link} target="_blank" rel="noreferrer" className="text-xs text-primary hover:underline">{proj.link}</a>}
                </div>
                <div className="flex flex-col gap-2">
                  <div className="flex bg-muted rounded-md overflow-hidden">
                    <button onClick={() => moveProject(proj.id, 'up')} className="p-2 hover:bg-accent text-muted-foreground transition-colors border-r border-border"><ArrowUp size={14} /></button>
                    <button onClick={() => moveProject(proj.id, 'down')} className="p-2 hover:bg-accent text-muted-foreground transition-colors"><ArrowDown size={14} /></button>
                  </div>
                  <div className="flex gap-2 justify-end">
                    <button onClick={() => handleEdit(proj)} className="text-primary hover:bg-accent p-2 rounded-md transition-colors"><Edit2 size={16} /></button>
                    <button onClick={() => deleteProject(proj.id)} className="text-destructive hover:bg-destructive/10 p-2 rounded-md transition-colors"><Trash2 size={16} /></button>
                  </div>
                </div>
              </div>
              <p className="mt-3 text-sm text-foreground">{proj.description}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {proj.technologies.map((tech, i) => <span key={i} className="px-2 py-1 bg-muted text-foreground border border-border rounded text-xs font-mono">{tech}</span>)}
              </div>
            </div>
          ))}
          {profile.projects.length === 0 && !isAdding && (
            <div className="text-center text-muted-foreground p-8 border-2 border-dashed rounded-lg border-border">No projects added yet.</div>
          )}
        </div>
      </div>
    </div>
  );
}

function EducationManager() {
  const { profile, addEducation, updateEducation, deleteEducation, moveEducation } = useStore();
  const [isAdding, setIsAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({ institution: '', degree: '', startDate: '', endDate: '', current: false, cgpa: '', percentage: '' });

  const handleAdd = () => {
    if (editingId) {
      updateEducation(editingId, form);
    } else {
      addEducation(form);
    }
    setIsAdding(false);
    setEditingId(null);
    setForm({ institution: '', degree: '', startDate: '', endDate: '', current: false, cgpa: '', percentage: '' });
  };

  const handleEdit = (edu: any) => {
    setForm({
      institution: edu.institution || '',
      degree: edu.degree || '',
      startDate: edu.startDate || '',
      endDate: edu.endDate || '',
      current: edu.current || false,
      cgpa: edu.cgpa || '',
      percentage: edu.percentage || ''
    });
    setEditingId(edu.id);
    setIsAdding(true);
  };

  const handleCancel = () => {
    setIsAdding(false);
    setEditingId(null);
    setForm({ institution: '', degree: '', startDate: '', endDate: '', current: false, cgpa: '', percentage: '' });
  };

  return (
    <div className="flex flex-col h-full">
      <div className="p-6 border-b border-border flex justify-between items-center bg-card sticky top-0 z-10">
        <h2 className="text-xl font-semibold">Education</h2>
        <button onClick={isAdding ? handleCancel : () => setIsAdding(true)} className="flex items-center gap-1 text-sm bg-muted hover:bg-accent px-3 py-1.5 rounded-md font-medium text-foreground">
          {isAdding ? <X size={16} /> : <Plus size={16} />} {isAdding ? 'Cancel' : 'Add New'}
        </button>
      </div>
      
      <div className="p-6 flex-1 overflow-y-auto bg-muted/30 dark:bg-transparent">
        {isAdding && (
          <div className="bg-card border text-sm border-border p-5 rounded-lg mb-6 shadow-sm space-y-4">
             <div><label className="block text-xs font-medium mb-1">Institution</label><input value={form.institution} onChange={e=>setForm({...form, institution: e.target.value})} className="w-full border border-input bg-card rounded p-2" /></div>
             <div><label className="block text-xs font-medium mb-1">Degree / Field of Study</label><input value={form.degree} onChange={e=>setForm({...form, degree: e.target.value})} className="w-full border border-input bg-card rounded p-2" placeholder="e.g. B.S. Computer Science" /></div>
             <div className="grid grid-cols-2 gap-4">
               <div><label className="block text-xs font-medium mb-1">Start Date</label><input type="month" value={form.startDate} onChange={e=>setForm({...form, startDate: e.target.value})} className="w-full border border-input bg-card rounded p-2" /></div>
               <div>
                  <label className="block text-xs font-medium mb-1">End Date</label>
                  <div className="flex gap-2 items-center">
                    <input type="month" disabled={form.current} value={form.endDate} onChange={e=>setForm({...form, endDate: e.target.value})} className="w-full border border-input bg-card rounded p-2 disabled:opacity-50" />
                    <label className="flex items-center gap-1 text-xs whitespace-nowrap"><input type="checkbox" checked={form.current} onChange={e=>setForm({...form, current: e.target.checked})} /> Present</label>
                  </div>
               </div>
             </div>
             <div className="grid grid-cols-2 gap-4">
               <div><label className="block text-xs font-medium mb-1">CGPA (Optional)</label><input type="text" value={form.cgpa} onChange={e=>setForm({...form, cgpa: e.target.value})} className="w-full border border-input bg-card rounded p-2" placeholder="e.g. 3.8/4.0" /></div>
               <div><label className="block text-xs font-medium mb-1">Percentage (Optional)</label><input type="text" value={form.percentage} onChange={e=>setForm({...form, percentage: e.target.value})} className="w-full border border-input bg-card rounded p-2" placeholder="e.g. 95%" /></div>
             </div>
            <button onClick={handleAdd} className="bg-primary text-primary-foreground px-4 py-2 rounded text-sm w-full font-medium mt-2 hover:bg-primary/90">{editingId ? 'Update Education' : 'Save Education'}</button>
          </div>
        )}

        <div className="space-y-4">
          {profile.education.map(edu => (
            <div key={edu.id} className="bg-card border border-border p-5 rounded-lg flex justify-between items-center shadow-sm">
              <div>
                <h3 className="font-semibold text-lg">{edu.degree}</h3>
                <div className="text-foreground">{edu.institution}</div>
                <div className="text-sm text-muted-foreground font-mono mt-1"><Calendar className="inline" size={14}/> {formatDate(edu.startDate)} - {edu.current ? 'Present' : formatDate(edu.endDate)}</div>
                {(edu.cgpa || edu.percentage) && <div className="text-sm text-muted-foreground mt-1">{edu.cgpa ? `CGPA: ${edu.cgpa}` : ''}{edu.cgpa && edu.percentage ? ' | ' : ''}{edu.percentage ? `Percentage: ${edu.percentage}` : ''}</div>}
              </div>
              <div className="flex flex-col lg:flex-row gap-2">
                 <div className="flex bg-muted rounded-md overflow-hidden mr-1">
                    <button onClick={() => moveEducation(edu.id, 'up')} className="p-2 hover:bg-accent text-muted-foreground transition-colors border-r border-border"><ArrowUp size={14} /></button>
                    <button onClick={() => moveEducation(edu.id, 'down')} className="p-2 hover:bg-accent text-muted-foreground transition-colors"><ArrowDown size={14} /></button>
                 </div>
                 <button onClick={() => handleEdit(edu)} className="text-primary hover:bg-accent p-2 rounded-md transition-colors"><Edit2 size={16} /></button>
                 <button onClick={() => deleteEducation(edu.id)} className="text-destructive hover:bg-destructive/10 p-2 rounded-md transition-colors"><Trash2 size={16} /></button>
              </div>
            </div>
          ))}
          {profile.education.length === 0 && !isAdding && (
             <div className="text-center text-muted-foreground p-8 border-2 border-dashed rounded-lg border-border">No education added yet.</div>
          )}
        </div>
      </div>
    </div>
  );
}

function SkillManager() {
  const { profile, addSkill, updateSkill, deleteSkill, moveSkill } = useStore();
  const [isAdding, setIsAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({ category: '', items: '' });

  const handleAdd = () => {
    const skillData = { category: form.category || 'General', items: form.items.split(',').map(s=>s.trim()).filter(Boolean) };
    if (editingId) {
      updateSkill(editingId, skillData);
    } else {
      addSkill(skillData);
    }
    setIsAdding(false);
    setEditingId(null);
    setForm({ category: '', items: '' });
  };

  const handleEdit = (skill: any) => {
    setForm({
      category: skill.category || '',
      items: (skill.items || []).join(', ')
    });
    setEditingId(skill.id);
    setIsAdding(true);
  };

  const handleCancel = () => {
    setIsAdding(false);
    setEditingId(null);
    setForm({ category: '', items: '' });
  };

  return (
    <div className="flex flex-col h-full">
      <div className="p-6 border-b border-border flex justify-between items-center bg-card sticky top-0 z-10">
        <h2 className="text-xl font-semibold">Skills</h2>
        <button onClick={isAdding ? handleCancel : () => setIsAdding(true)} className="flex items-center gap-1 text-sm bg-muted hover:bg-accent px-3 py-1.5 rounded-md font-medium text-foreground">
          {isAdding ? <X size={16} /> : <Plus size={16} />} {isAdding ? 'Cancel' : 'Add Group'}
        </button>
      </div>

      <div className="p-6 flex-1 overflow-y-auto bg-muted/30 dark:bg-transparent">
        {isAdding && (
          <div className="bg-card border text-sm border-border p-5 rounded-lg mb-6 shadow-sm space-y-4">
            <div><label className="block text-xs font-medium mb-1">Category (e.g. Languages, Frameworks)</label><input value={form.category} onChange={e=>setForm({...form, category: e.target.value})} className="w-full border border-input bg-card rounded p-2" /></div>
            <div><label className="block text-xs font-medium mb-1">Skills (comma separated)</label><input value={form.items} onChange={e=>setForm({...form, items: e.target.value})} className="w-full border border-input bg-card rounded p-2 font-mono text-xs" /></div>
            <button onClick={handleAdd} className="bg-primary text-primary-foreground px-4 py-2 rounded text-sm w-full font-medium hover:bg-primary/90">{editingId ? 'Update Skills' : 'Save Skills'}</button>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {profile.skills.map(skill => (
            <div key={skill.id} className="bg-card border border-border p-5 rounded-lg shadow-sm">
              <div className="flex justify-between items-start mb-3 border-b border-border pb-2">
                <h3 className="font-semibold text-foreground uppercase tracking-wider text-xs">{skill.category}</h3>
                <div className="flex -mr-1.5 -mt-1.5">
                  <div className="flex bg-muted rounded overflow-hidden mr-2 self-center">
                    <button onClick={() => moveSkill(skill.id, 'up')} className="px-1.5 py-1 hover:bg-accent text-muted-foreground transition-colors border-r border-border"><ArrowUp size={12} /></button>
                    <button onClick={() => moveSkill(skill.id, 'down')} className="px-1.5 py-1 hover:bg-accent text-muted-foreground transition-colors"><ArrowDown size={12} /></button>
                  </div>
                  <button onClick={() => handleEdit(skill)} className="text-primary hover:bg-accent p-1.5 rounded transition-colors"><Edit2 size={14} /></button>
                  <button onClick={() => deleteSkill(skill.id)} className="text-destructive hover:bg-destructive/10 p-1.5 rounded transition-colors"><Trash2 size={14} /></button>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {skill.items.map((item, i) => <span key={i} className="px-2 py-1 bg-primary text-primary-foreground rounded text-xs">{item}</span>)}
              </div>
            </div>
          ))}
          {profile.skills.length === 0 && !isAdding && (
            <div className="col-span-1 md:col-span-2 text-center text-muted-foreground p-8 border-2 border-dashed rounded-lg border-border">No skills added yet.</div>
          )}
        </div>
      </div>
    </div>
  );
}

function MiscManager() {
  const { profile, addMiscItem, updateMiscItem, deleteMiscItem, moveMiscItem } = useStore();
  const [isAdding, setIsAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({ type: 'Award', title: '', subtitle: '', date: '', description: '' });

  const handleAdd = () => {
    if (editingId) {
      updateMiscItem(editingId, form);
    } else {
      addMiscItem(form);
    }
    setIsAdding(false);
    setEditingId(null);
    setForm({ type: 'Award', title: '', subtitle: '', date: '', description: '' });
  };

  const handleEdit = (item: any) => {
    setForm({
      type: item.type || 'Award',
      title: item.title || '',
      subtitle: item.subtitle || '',
      date: item.date || '',
      description: item.description || ''
    });
    setEditingId(item.id);
    setIsAdding(true);
  };

  const handleCancel = () => {
    setIsAdding(false);
    setEditingId(null);
    setForm({ type: 'Award', title: '', subtitle: '', date: '', description: '' });
  };

  return (
    <div className="flex flex-col h-full">
      <div className="p-6 border-b border-border flex justify-between items-center bg-card sticky top-0 z-10">
        <div>
          <h2 className="text-xl font-semibold">Miscellaneous</h2>
          <p className="text-sm text-muted-foreground">Awards, Certifications, Volunteering, etc.</p>
        </div>
        <button onClick={isAdding ? handleCancel : () => setIsAdding(true)} className="flex items-center gap-1 text-sm bg-muted hover:bg-accent px-3 py-1.5 rounded-md font-medium text-foreground">
          {isAdding ? <X size={16} /> : <Plus size={16} />} {isAdding ? 'Cancel' : 'Add New'}
        </button>
      </div>

      <div className="p-6 flex-1 overflow-y-auto bg-muted/30 dark:bg-transparent">
        {isAdding && (
          <div className="bg-card border text-sm border-border p-5 rounded-lg mb-6 shadow-sm space-y-4">
             <div className="grid grid-cols-2 gap-4">
                <div>
                   <label className="block text-xs font-medium mb-1">Type</label>
                   <select value={form.type} onChange={e=>setForm({...form, type: e.target.value})} className="w-full border border-input bg-card rounded p-2">
                      <option>Award</option>
                      <option>Certification</option>
                      <option>Volunteering</option>
                      <option>Language</option>
                      <option>Other</option>
                   </select>
                </div>
                <div><label className="block text-xs font-medium mb-1">Title / Name</label><input value={form.title} onChange={e=>setForm({...form, title: e.target.value})} className="w-full border border-input bg-card rounded p-2" /></div>
                <div><label className="block text-xs font-medium mb-1">Subtitle (Issuer, Organization)</label><input value={form.subtitle} onChange={e=>setForm({...form, subtitle: e.target.value})} className="w-full border border-input bg-card rounded p-2" /></div>
                <div><label className="block text-xs font-medium mb-1">Date (Optional)</label><input type="month" value={form.date} onChange={e=>setForm({...form, date: e.target.value})} className="w-full border border-input bg-card rounded p-2" /></div>
             </div>
             <div>
                <label className="block text-xs font-medium mb-1">Description (Optional)</label>
                <textarea rows={3} value={form.description} onChange={e=>setForm({...form, description: e.target.value})} className="w-full border border-input bg-card rounded p-2 text-sm max-h-32" />
             </div>
            <button onClick={handleAdd} className="bg-primary text-primary-foreground px-4 py-2 rounded text-sm w-full font-medium mt-2 hover:bg-primary/90">{editingId ? 'Update Entry' : 'Save Entry'}</button>
          </div>
        )}

        <div className="space-y-4">
          {profile.miscellaneous?.map(item => (
            <div key={item.id} className="bg-card border border-border p-5 rounded-lg flex flex-col shadow-sm">
              <div className="flex justify-between items-start mb-2">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-primary mb-1">{item.type}</div>
                  <h3 className="font-semibold text-lg">{item.title}</h3>
                  {item.subtitle && <div className="text-foreground text-sm mt-0.5">{item.subtitle}</div>}
                  {item.date && <div className="text-sm text-muted-foreground font-mono mt-1"><Calendar className="inline mr-1" size={14}/>{formatDate(item.date)}</div>}
                </div>
                <div className="flex flex-col lg:flex-row gap-2">
                  <div className="flex bg-muted rounded-md overflow-hidden mr-1">
                    <button onClick={() => moveMiscItem(item.id, 'up')} className="p-2 hover:bg-accent text-muted-foreground transition-colors border-r border-border"><ArrowUp size={14} /></button>
                    <button onClick={() => moveMiscItem(item.id, 'down')} className="p-2 hover:bg-accent text-muted-foreground transition-colors"><ArrowDown size={14} /></button>
                  </div>
                  <button onClick={() => handleEdit(item)} className="text-primary hover:bg-accent p-2 rounded-md transition-colors"><Edit2 size={16} /></button>
                  <button onClick={() => deleteMiscItem(item.id)} className="text-destructive hover:bg-destructive/10 p-2 rounded-md transition-colors"><Trash2 size={16} /></button>
                </div>
              </div>
              {item.description && <p className="text-sm text-foreground mt-2 whitespace-pre-wrap">{item.description}</p>}
            </div>
          ))}
          {(!profile.miscellaneous || profile.miscellaneous.length === 0) && !isAdding && (
             <div className="text-center text-muted-foreground p-8 border-2 border-dashed rounded-lg border-border">No items added yet.</div>
          )}
        </div>
      </div>
    </div>
  );
}
