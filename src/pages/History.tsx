import { useStore } from '../store/useStore';
import { useState } from 'react';
import { format } from 'date-fns';
import { FileText, Download, Trash2, ArrowLeft, LayoutTemplate } from 'lucide-react';
import { ResumeTemplate, TemplateVariant } from '../components/ResumeTemplate';

export default function History() {
  const { resumes, deleteResume } = useStore();
  const [viewingResume, setViewingResume] = useState<string | null>(null);
  const [templateVariant, setTemplateVariant] = useState<TemplateVariant>('1');

  const activeResume = resumes.find(r => r.id === viewingResume);

  const [isCompilingPDF, setIsCompilingPDF] = useState(false);

  const handleDownloadPDF = async () => {
    if (!activeResume?.content) return;
    setIsCompilingPDF(true);
    let latexData = '';
    try {
    } catch (err: any) {
    } finally {
      setIsCompilingPDF(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  if (viewingResume && activeResume) {
    return (
      <div className="h-full flex flex-col bg-background">
        <div className="no-print bg-card border-b border-border p-4 flex flex-col sm:flex-row justify-between sm:items-center sticky top-0 z-10 gap-4">
          <div className="flex items-center gap-4">
            <button onClick={() => setViewingResume(null)} className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground shrink-0">
              <ArrowLeft size={16} /> Back to History
            </button>
            <div className="h-4 w-px bg-border hidden sm:block"></div>
            <span className="text-sm text-muted-foreground hidden sm:block">Generated {formatDate(activeResume.createdAt)}</span>
          </div>
          
          <div className="flex items-center gap-3 w-full sm:w-auto">
            <div className="flex items-center bg-muted py-1.5 px-3 rounded-lg border border-border flex-1 sm:flex-none">
               <LayoutTemplate size={16} className="text-muted-foreground mr-2 shrink-0" />
               <select 
                 value={templateVariant}
                 onChange={(e) => setTemplateVariant(e.target.value as TemplateVariant)}
                 className="bg-transparent text-sm w-full outline-none text-foreground"
               >
                 <option value="1">Template 1 (Standard)</option>
                 <option value="2">Template 2 (Modern)</option>
                 <option value="3">Template 3 (Executive)</option>
                 <option value="4">Template 4 (Compact)</option>
                 <option value="5">Template 5 (Primary Box)</option>
                 <option value="6">Template 6 (Red Accent)</option>
               </select>
            </div>
            <button onClick={handlePrint} className="flex items-center justify-center gap-2 bg-primary text-primary-foreground px-4 py-2 rounded-lg hover:bg-primary/90 transition-colors text-sm font-medium shrink-0">
              <Download size={16} /> Save PDF
            </button>
          </div>
        </div>
        
        <div className="flex-1 overflow-y-auto p-4 md:p-8 relative">
           <ResumeTemplate content={activeResume.content} variant={templateVariant} />
        </div>
      </div>
    );
  }

  return (
    <div className="p-8 max-w-4xl mx-auto">
      <header className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight mb-2">Resume History</h1>
        <p className="text-muted-foreground">Access your previously generated resumes based on past job descriptions.</p>
      </header>

      {resumes.length === 0 ? (
        <div className="text-center py-20 bg-card border border-border rounded-xl shadow-sm">
          <FileText size={48} className="mx-auto text-muted-foreground mb-4" />
          <h2 className="text-xl font-semibold mb-2">No History Yet</h2>
          <p className="text-muted-foreground max-w-sm mx-auto">Use the Resume Builder to generate customized resumes, and they will be saved here automatically.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {resumes.map(resume => (
            <div key={resume.id} className="bg-card border border-border rounded-xl p-6 shadow-sm flex flex-col md:flex-row justify-between items-start md:items-center gap-4 transition-colors hover:border-ring">
              <div className="flex items-start gap-4 flex-1 min-w-0">
                <div className="bg-accent text-primary p-3 rounded-lg shrink-0">
                  <FileText size={20} />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="font-semibold text-lg truncate">Target Job Match</h3>
                  <p className="text-sm text-muted-foreground mb-1">Generated {formatDate(resume.createdAt)}</p>
                  <p className="text-xs font-mono text-muted-foreground bg-muted p-2 rounded truncate block border border-border">
                    {resume.jobDescription.substring(0, 150)}...
                  </p>
                </div>
              </div>
              <div className="flex items-center shrink-0 w-full md:w-auto mt-4 md:mt-0 gap-2">
                <button 
                  onClick={() => setViewingResume(resume.id)}
                  className="flex-1 md:flex-none justify-center bg-muted hover:bg-accent px-4 py-2 rounded-md font-medium text-sm transition-colors"
                >
                  View Document
                </button>
                <button 
                  onClick={() => deleteResume(resume.id)}
                  className="shrink-0 p-2 text-destructive hover:bg-destructive/10 rounded-md border border-transparent hover:border-destructive/30 transition-colors"
                >
                  <Trash2 size={18} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function formatDate(iso: string) {
  try {
    return format(new Date(iso), 'MMM dd, yyyy \u2022 HH:mm');
  } catch(e) { return 'Unknown Date'; }
}
