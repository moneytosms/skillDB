import { useState, useMemo, useEffect, lazy, Suspense } from 'react';
import { useStore } from '../store/useStore';
import { generateJSONResume, useAI, aiErrorMessage } from '../lib/ai';
import { TaskModelSelector } from '../components/ModelSelector';
import { NeedsModel, useHasModel } from '../components/NeedsModel';
import { Download, Sparkles, Loader2, ArrowLeft, LayoutTemplate, Type, History, Edit2, Save, X, Clock, FileText, Code2, ChevronDown, Check, Info, Square } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { ResumePreview } from '../components/render/ResumePreview';
import { DesignPanel } from '../components/render/DesignPanel';
import type { Diagnostic } from '../lib/render/core';
import { renderPdf } from '../lib/render';
import { DEFAULT_OPTIONS, type RenderOptions } from '../lib/render/options';
import { findTemplate } from '../lib/render/templates';

const PowerEditor = lazy(() => import('../components/render/PowerEditor'));
import { jsonToLatex } from '../lib/latexGenerator';
import { toast } from 'sonner';
import { getJob, updateJob } from '../lib/jobs/jobs';
import type { Job } from '../lib/jobs/types';
import { preselectProfile } from '../lib/jobs/preselect';
import { profileToResume } from '../lib/profile';

type RouteState = { jobDescription?: string; jobId?: string; resumeId?: string } | null;

export default function ResumeBuilder() {
  const { profile, saveResume, recordPdf, setResumeOptions } = useStore();
  const location = useLocation();
  const routeState = location.state as RouteState;
  const [jobDesc, setJobDesc] = useState<string>(() => routeState?.jobDescription ?? ''); // from the omnibox or a job card
  const jobId = routeState?.jobId;
  const [job, setJob] = useState<Job | null>(null);
  const [customInstructions, setCustomInstructions] = useState('');
  const { run, stop, running: isGenerating } = useAI();
  const hasModel = useHasModel('tailor');
  const [generatedMd, setGeneratedMd] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [isEditingJson, setIsEditingJson] = useState(false);
  const [editedJson, setEditedJson] = useState('');

  // LaTeX state
  const [latexTemplate, setLatexTemplate] = useState('1');
  const [latexStyle, setLatexStyle] = useState('Tech / ATS-Optimized');
  const [latexFont, setLatexFont] = useState('Sans-Serif');
  const [latexDocType, setLatexDocType] = useState('Resume');
  const [isGeneratingLatex, setIsGeneratingLatex] = useState(false);
  const [generatedLatex, setGeneratedLatex] = useState('');
  const [showLatexView, setShowLatexView] = useState(false);
  const [regenerationPrompt, setRegenerationPrompt] = useState('');
  const [isCompilingPDF, setIsCompilingPDF] = useState(false);
  const [options, setOptions] = useState<RenderOptions>(DEFAULT_OPTIONS);
  const [customSource, setCustomSource] = useState<string | null>(null); // power mode edits; null = template as-is
  const [showSource, setShowSource] = useState(false);
  const [diagnostics, setDiagnostics] = useState<Diagnostic[]>([]);
  const [currentResumeId, setCurrentResumeId] = useState<string | null>(null);

  // also grab resumes from store
  const { resumes, deleteResume } = useStore();

  // Job card hand-off: load the job, prefill its JD when nothing was passed in.
  useEffect(() => {
    if (!jobId) return;
    let live = true;
    getJob(jobId).then((j) => {
      if (!live || !j) return;
      setJob(j);
      setJobDesc((prev) => prev || j.jd || '');
    });
    return () => {
      live = false;
    };
  }, [jobId]);

  // Open a saved tailored resume from a job card.
  const openResumeId = routeState?.resumeId;
  useEffect(() => {
    if (!openResumeId) return;
    const r = resumes.find((x) => x.id === openResumeId);
    if (!r) return;
    setGeneratedMd(r.content);
    setCurrentResumeId(r.id);
    setOptions(r.options ?? DEFAULT_OPTIONS);
    setCustomSource(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- open once on mount
  }, [openResumeId]);

  const linkToJob = async (resumeId: string) => {
    if (!jobId) return;
    await updateJob(jobId, { resumeId });
    toast.success(job ? `Linked to ${job.company}` : 'Resume linked to job');
  };

  // Zero-AI path: rank the vault against the JD and save it as a resume.
  const handleBuildWithoutAI = async () => {
    if (!jobDesc.trim()) return;
    const content = JSON.stringify(profileToResume(preselectProfile(jobDesc, profile)), null, 2);
    setGeneratedMd(content);
    const id = saveResume({ jobDescription: jobDesc, content, jobId });
    setCurrentResumeId(id);
    await linkToJob(id);
  };

  const handleGenerate = async () => {
    if (!jobDesc.trim()) {
      setError('Please provide a job description.');
      return;
    }
    
    setError(null);

    const profileContext = JSON.stringify(profile, null, 2);

    let fullPromptContext = jobDesc;
    if (customInstructions.trim()) {
      fullPromptContext = `Job Description:\n${jobDesc}\n\nUser Custom Instructions/Preferences:\n${customInstructions}`;
    }

    try {
      const jsonStr = await run((signal) => generateJSONResume(fullPromptContext, profileContext, {
        docType: latexDocType,
        style: latexStyle,
        font: latexFont,
        regenerationPrompt,
        currentResumeJson: generatedMd || undefined
      }, signal));
      if (jsonStr === undefined) return;
      setGeneratedMd(jsonStr);
      setRegenerationPrompt(''); // Clear prompt after successful generation
      const id = saveResume({
        jobDescription: fullPromptContext,
        content: jsonStr,
        jobId,
      });
      setCurrentResumeId(id);
      await linkToJob(id);
    } catch (err: any) {
      setError(aiErrorMessage(err));
    }
  };

  const handleGenerateLatex = async () => {
    if (!generatedMd) return;
    setIsGeneratingLatex(true);
    try {
      const result = jsonToLatex(generatedMd, latexTemplate, latexFont.toLowerCase().includes('sans') ? 'sans' : latexFont.toLowerCase().includes('serif') ? 'serif' : latexFont.toLowerCase().includes('mono') ? 'mono' : 'sans');
      setGeneratedLatex(result);
      setShowLatexView(true);
    } catch (err: any) {
      toast.error(err.message || 'LaTeX Generation failed');
    } finally {
      setIsGeneratingLatex(false);
    }
  };

  const resumeData = useMemo(() => {
    try { return generatedMd ? JSON.parse(generatedMd) : null; } catch { return null; }
  }, [generatedMd]);

  const source = customSource ?? findTemplate(options.template).source;

  // Design options persist with the resume they were made for.
  useEffect(() => {
    if (!currentResumeId) return;
    const t = setTimeout(() => setResumeOptions(currentResumeId, options), 500);
    return () => clearTimeout(t);
  }, [currentResumeId, options, setResumeOptions]);

  const handleDownloadPDF = async () => {
    setIsCompilingPDF(true);
    try {
      const pdf = await renderPdf(source, resumeData, options);
      if (currentResumeId) recordPdf(currentResumeId, pdf, options);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([pdf], { type: 'application/pdf' }));
      a.download = `${profile.personalInfo.name ? profile.personalInfo.name.replace(/\s+/g, '_') : 'resume'}.pdf`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } catch (err: any) {
      toast.error(err.message || 'PDF compile failed');
    } finally {
      setIsCompilingPDF(false);
    }
  };

  if (generatedMd) {
    return (
      <div className="h-full flex flex-col bg-background print:h-auto print:bg-background">
        <div className="no-print bg-card border-b border-border p-4 flex flex-col sm:flex-row justify-between sm:items-start sticky top-0 z-10 gap-4">
          <div className="flex-1 w-full max-w-xl min-w-0 mr-4 mt-1 flex items-center">
             <input 
               type="text" 
               placeholder="How should I adjust this? (e.g. 'Make it management focused', 'Shorten it')"
               value={regenerationPrompt}
               onChange={(e) => setRegenerationPrompt(e.target.value)}
               onKeyDown={(e) => { if (e.key === 'Enter') { handleGenerate(); } }}
               disabled={!hasModel}
               className="w-full bg-card border border-input rounded-lg px-4 py-2 text-sm text-foreground outline-none focus-visible:border-ring transition-colors"
             />
          </div>
          
          <div className="flex flex-col gap-3 w-full sm:w-auto">
            {/* Template & Styling Tools */}
            <div className="flex items-center gap-2 flex-wrap sm:justify-end">
              <div className="flex items-center bg-muted py-1.5 px-3 rounded-lg border border-border flex-1 sm:flex-none">
                 <select 
                   aria-label="LaTeX template"
                   value={latexTemplate} 
                   onChange={(e) => { setLatexTemplate(e.target.value); setGeneratedLatex(''); setShowLatexView(false); }}
                   className="bg-transparent text-sm w-full outline-none text-foreground max-w-[150px] truncate"
                 >
                   <option value="1">Temp 1 (Tech)</option>
                   <option value="2">Temp 2 (Modern)</option>
                   <option value="3">Temp 3 (Minimal)</option>
                   <option value="4">Temp 4 (Deedy CV)</option>
                   <option value="5">Temp 5 (Dev Std)</option>
                   <option value="6">Temp 6 (Academic)</option>
                 </select>
              </div>

              <div className="flex items-center bg-muted py-1.5 px-3 rounded-lg border border-border flex-1 sm:flex-none">
                 <select 
                   value={latexStyle} onChange={(e) => { setLatexStyle(e.target.value); setGeneratedLatex(''); setShowLatexView(false); }}
                   className="bg-transparent text-sm w-full outline-none text-foreground max-w-[150px] truncate"
                 >
                   <option value="Minimalist & Clean">Minimalist</option>
                   <option value="Bold & Modern">Bold Modern</option>
                   <option value="Academic / Traditional">Academic</option>
                   <option value="Tech / ATS-Optimized">ATS-Optimized</option>
                 </select>
              </div>

              <div className="flex items-center bg-muted py-1.5 px-3 rounded-lg border border-border flex-1 sm:flex-none">
                 <select 
                   value={latexFont} onChange={(e) => { setLatexFont(e.target.value); setGeneratedLatex(''); setShowLatexView(false); }}
                   className="bg-transparent text-sm w-full outline-none text-foreground max-w-[130px] truncate"
                 >
                   <option value="Serif">Serif</option>
                   <option value="Sans-Serif">Sans-Serif</option>
                   <option value="Monospace/Typewriter">Monospace</option>
                   <option value="Compact">Compact</option>
                   <option value="Spacious">Spacious</option>
                 </select>
              </div>

              <div className="flex items-center bg-muted py-1.5 px-3 rounded-lg border border-border flex-1 sm:flex-none">
                 <select 
                   value={latexDocType} onChange={(e) => { setLatexDocType(e.target.value); setGeneratedLatex(''); setShowLatexView(false); }}
                   className="bg-transparent text-sm w-full outline-none text-foreground max-w-[150px] truncate"
                 >
                   <option value="Resume">Resume</option>
                   <option value="CV">CV</option>
                   <option value="Resume + Cover Letter">Resume + Cover</option>
                   <option value="CV + Cover Letter">CV + Cover</option>
                 </select>
              </div>
            </div>
            
            {/* Button Actions */}
            <div className="flex items-center gap-2 flex-wrap sm:justify-end">
              <button 
                onClick={() => {
                  if (!isEditingJson) setEditedJson(generatedMd || '');
                  setIsEditingJson(!isEditingJson);
                  setGeneratedLatex('');
                }} 
                className="flex items-center justify-center gap-2 bg-muted text-foreground px-4 py-2 rounded-lg hover:bg-accent transition-colors text-sm font-medium shrink-0"
              >
                {isEditingJson ? <><Save size={16} /> Save Data</> : <><Edit2 size={16} /> Edit Data</>}
              </button>

              <button 
                onClick={handleGenerate}
                disabled={isGenerating || !hasModel}
                className="flex items-center justify-center gap-2 bg-primary text-primary-foreground px-4 py-2 rounded-lg hover:bg-primary/90 transition-colors text-sm font-medium shrink-0 disabled:opacity-50"
              >
                {isGenerating ? <><Loader2 size={16} className="animate-spin" /> ...</> : <><Sparkles size={16} /> Regenerate</>}
              </button>

              {isGenerating && (
                <button
                  type="button"
                  onClick={stop}
                  className="flex items-center justify-center gap-2 bg-secondary text-secondary-foreground border border-border px-4 py-2 rounded-lg hover:bg-accent transition-colors text-sm font-medium shrink-0"
                >
                  <Square size={16} /> Stop
                </button>
              )}

              <button 
                onClick={() => {
                  if (showLatexView) {
                    setShowLatexView(false);
                  } else {
                    if (generatedLatex) {
                       setShowLatexView(true);
                    } else {
                       handleGenerateLatex();
                    }
                  }
                }}
                disabled={isGeneratingLatex}
                className="flex items-center justify-center gap-2 bg-primary text-primary-foreground px-4 py-2 rounded-lg hover:bg-primary/90 transition-colors text-sm font-medium shrink-0 disabled:opacity-50"
              >
                {isGeneratingLatex ? <><Loader2 size={16} className="animate-spin" /> ...</> : showLatexView ? <><LayoutTemplate size={16} /> View Preview</> : <><FileText size={16} /> View LaTeX Code</>}
              </button>

              {!showLatexView && (
                <button onClick={handleDownloadPDF} disabled={isCompilingPDF} className="flex items-center justify-center gap-2 bg-primary text-primary-foreground px-4 py-2 rounded-lg hover:bg-primary/90 transition-colors text-sm font-medium shrink-0 disabled:opacity-50">
                  {isCompilingPDF ? <><Loader2 size={16} className="animate-spin" /> Compiling...</> : <><Download size={16} /> Download PDF</>}
                </button>
              )}
            </div>
          </div>
        </div>
        
        <div className="flex-1 overflow-y-auto p-4 md:p-8 relative print:p-0 print:overflow-visible print:block">
           {isEditingJson ? (
             <div className="max-w-[850px] mx-auto h-full flex flex-col">
               <div className="flex justify-between items-center mb-2">
                 <h2 className="text-sm font-semibold">Raw JSON Edit</h2>
                 <button 
                   onClick={() => {
                     try {
                        JSON.parse(editedJson); // basic validation
                        setGeneratedMd(editedJson);
                        setIsEditingJson(false);
                     } catch(e) {
                        toast.error("Invalid JSON data");
                     }
                   }}
                   className="text-xs bg-primary text-primary-foreground px-3 py-1.5 rounded-md font-medium"
                 >
                   Apply Changes
                 </button>
               </div>
               <textarea 
                 value={editedJson}
                 onChange={(e) => setEditedJson(e.target.value)}
                 className="w-full flex-1 p-4 font-mono text-xs md:text-sm bg-card border border-input rounded-lg shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-ring overflow-y-auto min-h-[600px]"
                 spellCheck="false"
               />
             </div>
           ) : showLatexView && generatedLatex ? (
              <div className="max-w-[850px] mx-auto h-full flex flex-col space-y-3">
                <div className="flex justify-between items-center">
                  <span className="font-medium text-green-600 dark:text-green-500 flex items-center gap-1"><Check size={16}/> LaTeX Generation Complete</span>
                  <div className="flex gap-4 items-center">
                    <button onClick={() => {
                        const element = document.createElement("a");
                        const file = new Blob([generatedLatex], {type: 'text/plain'});
                        element.href = URL.createObjectURL(file);
                        element.download = "resume.tex";
                        document.body.appendChild(element); // Required for this to work in FireFox
                        element.click();
                        document.body.removeChild(element);
                    }} className="text-primary hover:text-primary/80 text-sm font-bold flex items-center gap-1"><Download size={14} /> Download .tex</button>
                    
                    <form action="https://www.overleaf.com/docs" method="POST" target="_blank" className="m-0 p-0 inline-flex">
                       <input type="hidden" name="snip" value={generatedLatex} />
                       <button type="submit" className="text-primary hover:text-primary/80 text-sm font-bold flex items-center gap-1"><LayoutTemplate size={14} /> Open in Overleaf</button>
                    </form>

                    <button onClick={() => {
                        navigator.clipboard.writeText(generatedLatex);
                        toast.success("LaTeX copied to clipboard!");
                    }} className="text-primary hover:text-primary/80 text-sm font-medium flex items-center gap-1"><FileText size={14} /> Copy LaTeX</button>
                  </div>
                </div>
                <textarea 
                  value={generatedLatex} 
                  readOnly 
                  className="w-full flex-1 min-h-[600px] p-4 font-mono text-xs md:text-sm bg-card border border-input rounded-lg focus:outline-none" 
                />
              </div>
           ) : (
            <>
             {resumeData ? (
               <div className="flex flex-col lg:flex-row gap-6 items-start">
                 <aside className="w-full lg:w-72 shrink-0 bg-card border border-border rounded-xl shadow-sm p-4 lg:sticky lg:top-0 space-y-4">
                   <div className="flex rounded-lg bg-secondary p-1 text-sm" role="group" aria-label="Design mode">
                     <button type="button" aria-pressed={!showSource} onClick={() => setShowSource(false)} className={`flex-1 rounded-md py-1 ${!showSource ? 'bg-card shadow-sm' : 'text-muted-foreground'}`}>Design</button>
                     <button type="button" aria-pressed={showSource} onClick={() => setShowSource(true)} className={`flex-1 rounded-md py-1 ${showSource ? 'bg-card shadow-sm' : 'text-muted-foreground'}`}>Typst source</button>
                   </div>
                   {showSource ? (
                     <p className="text-xs text-muted-foreground">
                       Edit the template directly. Changes apply to this session only.{' '}
                       {customSource !== null && <button type="button" onClick={() => setCustomSource(null)} className="underline hover:text-foreground">Reset to template</button>}
                     </p>
                   ) : (
                     <DesignPanel options={options} onChange={(o) => { if (o.template !== options.template) setCustomSource(null); setOptions(o); }} source={source} data={resumeData} />
                   )}
                 </aside>
                 {showSource && (
                   <div className="w-full lg:flex-1 lg:h-[calc(100vh-14rem)] min-w-0">
                     <Suspense fallback={<div className="flex items-center gap-2 text-sm text-muted-foreground p-4"><Loader2 size={16} className="animate-spin" /> Loading editor</div>}>
                       <PowerEditor value={source} onChange={setCustomSource} diagnostics={diagnostics} />
                     </Suspense>
                   </div>
                 )}
                 <div className="w-full lg:flex-1 min-w-0">
                   <ResumePreview source={source} data={resumeData} options={options} onDiagnostics={setDiagnostics} />
                 </div>
               </div>
             ) : (
               <p role="alert" className="text-sm text-muted-foreground">Resume data is not valid JSON. Use Edit Data to fix it.</p>
             )}
            </>
           )}
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-8 max-w-4xl mx-auto h-full flex flex-col">
      <header className="mb-6 shrink-0">
        <h1 className="text-3xl font-bold tracking-tight mb-2 flex items-center gap-2">
          Resume Builder <Sparkles size={24} className="text-muted-foreground" />
        </h1>
        <p className="text-muted-foreground">Paste a job description below. We'll contextualize your profile vault into a targeted, ATS-friendly JSON format rendered as a clean template.</p>
        {job && <p className="text-sm text-muted-foreground mt-2">Tailoring for {job.company} - {job.role}</p>}
      </header>

      {error && (
        <div className="bg-destructive/10 text-destructive p-4 rounded-md mb-6 border border-destructive/30 flex justify-between">
          <span>{error}</span>
          <Link to="/settings/providers" className="text-destructive underline uppercase text-xs font-bold py-1">Go to Settings</Link>
        </div>
      )}

      <div className="flex-1 flex flex-col min-h-0 bg-card border border-border rounded-xl shadow-sm overflow-hidden mb-6">
        <div className="p-4 border-b border-border bg-muted/50 flex justify-between items-center">
            <h2 className="font-semibold text-sm">Target Job Description</h2>
        </div>
        <textarea
          value={jobDesc}
          onChange={(e) => setJobDesc(e.target.value)}
          placeholder="Paste the requirements, responsibilities, and details of the job here..."
          className="flex-1 p-6 w-full resize-none focus:outline-none focus-visible:ring-2 focus-visible:ring-ring/20 font-mono text-sm leading-relaxed bg-transparent placeholder:text-muted-foreground min-h-[200px]"
        />
      </div>

      <div className="bg-card border border-border rounded-xl shadow-sm overflow-hidden mb-6 shrink-0">
        <div className="p-4 border-b border-border bg-muted/50">
            <h2 className="font-semibold text-sm">Custom Instructions (Optional)</h2>
        </div>
        <textarea
          value={customInstructions}
          onChange={(e) => setCustomInstructions(e.target.value)}
          placeholder="e.g., 'Emphasize my leadership skills', 'Focus on backend technologies', 'Make sure to include my LeetCode profile', 'Ensure the resume fills the entire page'"
          className="p-4 w-full resize-none focus:outline-none focus-visible:ring-2 focus-visible:ring-ring/20 text-sm leading-relaxed bg-transparent placeholder:text-muted-foreground h-24"
        />
      </div>

      <div className="shrink-0 flex justify-end gap-3">
        {resumes.length > 0 && (
          <button 
            onClick={() => setShowHistory(true)}
            className="bg-transparent text-muted-foreground px-6 py-3 rounded-xl hover:bg-muted transition-colors text-sm font-semibold flex items-center gap-2"
          >
            <History size={16} /> History
          </button>
        )}
        <button 
          onClick={() => {
            setJobDesc('');
            setCustomInstructions('');
          }}
          className="bg-transparent text-muted-foreground px-6 py-3 rounded-xl hover:bg-muted transition-colors text-sm font-semibold"
        >
          Clear
        </button>
        <button
          type="button"
          onClick={handleBuildWithoutAI}
          disabled={!jobDesc.trim()}
          className="bg-secondary text-secondary-foreground border border-border px-6 py-3 rounded-xl hover:bg-accent disabled:cursor-not-allowed disabled:text-muted-foreground transition-colors text-sm font-semibold"
        >
          Build without AI
        </button>
        {hasModel && <TaskModelSelector task="tailor" className="max-w-64" />}
        {hasModel && (
        <button
          onClick={handleGenerate}
          disabled={isGenerating || !jobDesc.trim() || profile.experience.length === 0}
          className="bg-primary text-primary-foreground px-8 py-3 rounded-xl hover:bg-primary/90 disabled:bg-muted disabled:text-muted-foreground disabled:cursor-not-allowed transition-colors text-sm font-semibold flex items-center gap-2 shadow-lg shadow-primary/20"
        >
          {isGenerating ? <><Loader2 size={18} className="animate-spin" /> Generating...</> : 'Generate Resume'}
        </button>
        )}
        {isGenerating && (
          <button
            type="button"
            onClick={stop}
            className="bg-secondary text-secondary-foreground border border-border px-6 py-3 rounded-xl hover:bg-accent transition-colors text-sm font-semibold flex items-center gap-2"
          >
            <Square size={16} /> Stop
          </button>
        )}
      </div>
      
      {!hasModel && (
        <div className="mt-6">
          <NeedsModel feature="Resume generation" />
        </div>
      )}

      {profile.experience.length === 0 && (
         <p className="text-center text-sm text-muted-foreground mt-4">
           You need to add at least one experience entry in your <Link to="/profile" className="underline text-foreground">Vault</Link> first.
         </p>
      )}

      {/* History Modal */}
      {showHistory && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-[2px] z-50 flex justify-end">
          <div className="bg-card w-[400px] h-full shadow-2xl flex flex-col border-l border-border">
            <div className="p-4 border-b border-border flex justify-between items-center">
              <h2 className="font-semibold flex items-center gap-2 text-foreground"><History size={18} /> Generated Resumes</h2>
              <button onClick={() => setShowHistory(false)} aria-label="Close history" className="text-muted-foreground hover:text-foreground p-1 rounded-md hover:bg-muted">
                <X size={20} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3">
              {resumes.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center mt-10">No history yet.</p>
              ) : (
                resumes.map(r => (
                  <div key={r.id} className="bg-muted border border-border p-3 rounded-lg flex flex-col gap-2 relative">
                     <button 
                       onClick={() => deleteResume(r.id)}
                       aria-label="Delete resume"
                       className="absolute top-2 right-2 text-muted-foreground hover:text-destructive p-1"
                     >
                       <X size={14} />
                     </button>
                     <p className="text-xs text-muted-foreground flex items-center gap-1">
                       <Clock size={12} /> {new Date(r.createdAt).toLocaleString()}
                     </p>
                     <p className="text-sm text-foreground font-medium line-clamp-2 leading-snug">
                       {r.jobDescription.split('\n')[0] || 'Generated Resume'}
                     </p>
                     <button
                       onClick={() => {
                         setGeneratedMd(r.content);
                         setCurrentResumeId(r.id);
                         setOptions(r.options ?? DEFAULT_OPTIONS);
                         setCustomSource(null);
                         setShowHistory(false);
                       }}
                       className="mt-2 text-xs font-semibold text-primary bg-primary/10 py-1.5 px-3 rounded text-center hover:bg-primary/20 transition-colors"
                     >
                       Load Resume
                     </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
