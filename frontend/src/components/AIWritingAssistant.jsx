import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, CircleHelp, FileText, LoaderCircle, RotateCcw, Sparkles, WandSparkles, X } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api';
import { blankCV } from '../data';
import './FormControls.css';

const ACTIONS = [
  ['summary', 'Professional summary'],
  ['bullets', 'Resume bullet points'],
  ['enhance', 'Work experience enhancement'],
  ['grammar', 'Grammar and spelling'],
  ['tone', 'Professional tone'],
  ['actionVerbs', 'Action verb suggestions'],
  ['project', 'Project description'],
  ['coverLetter', 'Cover letter'],
  ['tailor', 'Job-specific tailoring'],
  ['skills', 'Evidence-based skill recommendations']
];
const VALID_ACTIONS = new Set(ACTIONS.map(([value]) => value));
const EDITOR_TABS = new Set(['personal', 'summary', 'experience', 'education', 'projects', 'skills', 'coverLetter', 'design']);

function defaultTarget(action) {
  if (action === 'coverLetter') return 'coverLetter';
  if (action === 'skills') return 'skills';
  if (action === 'project') return 'project';
  if (['bullets', 'enhance', 'actionVerbs'].includes(action)) return 'experience';
  return 'summary';
}

function normalized(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/\.+(?=$|[^a-z0-9+#.])/g, ' ')
    .replace(/[^a-z0-9+#.]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function containsNormalizedTerm(evidence, term) {
  const needle = normalized(term);
  if (!needle) return false;
  return (` ${normalized(evidence)} `).includes(` ${needle} `);
}

function targetText(cv, target, experienceId, projectId) {
  if (target === 'summary') return cv.summary || '';
  if (target === 'experience') return cv.experience.find(item => item.id === experienceId)?.bullets?.filter(Boolean).join('\n') || '';
  if (target === 'project') return cv.projects.find(item => item.id === projectId)?.description || '';
  if (target === 'skills') return cv.skills.join(', ');
  if (target === 'coverLetter') return cv.coverLetter || '';
  return '';
}

function candidateText(cv) {
  const values = [];
  function collect(value, key = '') {
    if (key === 'design' || key === 'id') return;
    if (typeof value === 'string') {
      if (value.trim()) values.push(value.trim());
    } else if (Array.isArray(value)) value.forEach(item => collect(item));
    else if (value && typeof value === 'object') Object.entries(value).forEach(([childKey, child]) => collect(child, childKey));
  }
  collect(cv);
  return values.join('\n').slice(0, 10000);
}

function mergeWithoutDuplicates(original, addition) {
  const normalizedOriginal = normalized(original);
  if (!addition.trim() || normalizedOriginal.includes(normalized(addition))) return original;
  const existing = new Set(String(original || '').split(/\r?\n/).map(line => normalized(line)));
  const unique = addition.split(/\r?\n/).map(line => line.trim()).filter(line => {
    const key = normalized(line.replace(/^[-*•\d.)\s]+/, ''));
    if (!key || existing.has(key)) return false;
    existing.add(key);
    return true;
  });
  if (!unique.length) return original;
  return [String(original || '').trim(), unique.join('\n')].filter(Boolean).join('\n');
}

function extractSkillNames(value, evidence) {
  return String(value || '').split(/[,\n]/).filter(line => !/^\s*evidence\s*:/i.test(line)).map(line => line
    .replace(/^skill\s*:\s*/i, '')
    .replace(/\s*(?:—|-)\s*evidence\s*:.*$/i, '')
    .trim())
    .filter(skill => skill && containsNormalizedTerm(evidence, skill));
}

export default function AIWritingAssistant() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const preferredResumeId = searchParams.get('resume') || '';
  const requestedAction = VALID_ACTIONS.has(searchParams.get('action')) ? searchParams.get('action') : 'summary';
  const requestedReturnTab = searchParams.get('returnTab') || '';
  const seedText = useRef('');
  const [resumes, setResumes] = useState([]);
  const [resumeId, setResumeId] = useState(preferredResumeId);
  const [resume, setResume] = useState(null);
  const [cv, setCv] = useState(blankCV);
  const [action, setAction] = useState(requestedAction);
  const [target, setTarget] = useState(defaultTarget(requestedAction));
  const [experienceId, setExperienceId] = useState('');
  const [projectId, setProjectId] = useState('');
  const [sourceText, setSourceText] = useState('');
  const [jobDescription, setJobDescription] = useState('');
  const [draft, setDraft] = useState('');
  const [draftSkills, setDraftSkills] = useState([]);
  const [improveOptions, setImproveOptions] = useState([]);
  const [pendingText, setPendingText] = useState(null);
  const [pendingMode, setPendingMode] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    try {
      const seed = JSON.parse(sessionStorage.getItem('forma_ai_seed') || 'null');
      sessionStorage.removeItem('forma_ai_seed');
      if (seed?.resumeId === preferredResumeId && seed?.action === requestedAction) seedText.current = seed.text || '';
    } catch {
      seedText.current = '';
    }
  }, []);

  useEffect(() => {
    api('/resumes').then(data => {
      setResumes(data.resumes);
      if (data.resumes.length) setResumeId(current => data.resumes.some(item => item.id === current) ? current : data.resumes[0].id);
    }).catch(e => setError(e.message));
  }, []);

  useEffect(() => {
    if (!resumeId) return;
    setResume(null);
    api(`/resumes/${resumeId}`).then(({ resume: loaded }) => {
      const content = { ...blankCV, ...loaded.content, personal: { ...blankCV.personal, ...loaded.content.personal } };
      const firstExperienceId = content.experience[0]?.id || '';
      const firstProjectId = content.projects[0]?.id || '';
      setError('');
      setResume(loaded);
      setCv(content);
      setExperienceId(firstExperienceId);
      setProjectId(firstProjectId);
      const initialSeed = seedText.current;
      seedText.current = '';
      setSourceText(initialSeed || targetText(content, target, firstExperienceId, firstProjectId));
      setDraft('');
      setDraftSkills([]); setImproveOptions([]);
      setPendingText(null);
      setPendingMode(null);
      setMessage('');
    }).catch(e => setError(e.message));
  }, [resumeId]);

  const allCandidateEvidence = useMemo(() => candidateText(cv), [cv]);
  const activeText = action === 'skills' ? allCandidateEvidence : sourceText;
  const jobRequired = ['coverLetter', 'tailor'].includes(action);
  function returnToResumeEditor(selectedResume = resume) {
    if (!selectedResume?.id) return;
    const sectionByTarget = { experience: 'experience', project: 'projects' };
    const tab = EDITOR_TABS.has(requestedReturnTab)
      ? requestedReturnTab
      : sectionByTarget[target] || target;
    navigate(`/editor/${encodeURIComponent(selectedResume.id)}?tab=${encodeURIComponent(EDITOR_TABS.has(tab) ? tab : 'summary')}`);
  }

  function chooseAction(nextAction) {
    setAction(nextAction);
    const nextTarget = nextAction === 'coverLetter' ? 'coverLetter'
      : nextAction === 'skills' ? 'skills'
        : nextAction === 'project' ? 'project'
          : ['bullets', 'enhance', 'actionVerbs'].includes(nextAction) ? 'experience'
            : nextAction === 'summary' ? 'summary' : target;
    setTarget(nextTarget);
    setSourceText(targetText(cv, nextTarget, experienceId, projectId));
    setDraft('');
    setDraftSkills([]); setImproveOptions([]);
    setPendingText(null);
    setPendingMode(null);
    setMessage('');
  }

  function chooseTarget(nextTarget) {
    setTarget(nextTarget);
    setSourceText(targetText(cv, nextTarget, experienceId, projectId));
    setDraft('');
    setDraftSkills([]); setImproveOptions([]);
    setPendingText(null);
    setPendingMode(null);
    setMessage('');
  }

  async function generate(nextAction = action, text = activeText, isRegenerate = false) {
    if (!resumeId || !resume) return setError('Choose a saved CV before generating a suggestion.');
    const source = text.trim().length >= 3 ? text : allCandidateEvidence;
    if (source.trim().length < 3) return setError('Add source content or select a CV section for the assistant to use.');
    if (['coverLetter', 'tailor'].includes(nextAction) && !jobDescription.trim()) return setError('Add a job description for this action.');
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const result = await api('/ai/generate', {
        method: 'POST',
        body: JSON.stringify({
          action: nextAction,
          text: source.slice(0, 10000),
          role: cv.personal.headline,
          experience: allCandidateEvidence.slice(0, 12000),
          jobDescription: jobDescription.slice(0, 8000),
          regenerate: isRegenerate
        })
      });
      setDraft(result.text);
      setDraftSkills(result.skills || []);
      setImproveOptions(Array.isArray(result.options) && result.options.length > 1 ? result.options : []);
      setPendingText(null);
      setPendingMode(null);
      setMessage(result.options?.length > 1
        ? `${result.options.length} improved versions ready. Pick the one you like, edit it, then choose Replace or Append.`
        : 'Suggestion ready. Edit it, then choose Replace or Append to stage it for review.');
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  function stageReplace() {
    setPendingText(draft.trim());
    setPendingMode('replace');
    setMessage('Replacement staged. The saved CV is unchanged until you accept.');
  }

  function stageAppend() {
    setPendingMode('append');
    if (target === 'skills') {
      const current = sourceText.split(',').map(skill => skill.trim()).filter(Boolean);
      const additions = extractSkillNames(draft, allCandidateEvidence);
      setPendingText([...new Set([...current, ...additions].filter(Boolean))].join(', '));
    } else {
      setPendingText(mergeWithoutDuplicates(sourceText, draft));
    }
    setMessage('Append staged without duplicate lines. The saved CV is unchanged until you accept.');
  }

  function undoStage() {
    setPendingText(null);
    setPendingMode(null);
    setMessage('Staged change undone. Your saved CV is unchanged.');
  }

  function rejectSuggestion() {
    setDraft('');
    setDraftSkills([]); setImproveOptions([]);
    setPendingText(null);
    setPendingMode(null);
    setError('');
    returnToResumeEditor();
  }

  async function acceptSuggestion() {
    if (!resume || pendingText === null) return;
    if (target === 'experience' && !experienceId) return setError('Choose an experience entry first.');
    if (target === 'project' && !projectId) return setError('Choose a project first.');
    let updated = { ...cv };
    if (target === 'summary') updated.summary = pendingText;
    else if (target === 'coverLetter') updated.coverLetter = pendingText;
    else if (target === 'experience') {
      updated.experience = cv.experience.map(item => item.id !== experienceId ? item : ({
        ...item,
        bullets: pendingText.split(/\r?\n/).map(line => line.replace(/^[-*•\d.)\s]+/, '').trim()).filter(Boolean)
      }));
    } else if (target === 'project') {
      updated.projects = cv.projects.map(item => item.id === projectId ? { ...item, description: pendingText } : item);
    } else if (target === 'skills') {
      const skills = extractSkillNames(pendingText, allCandidateEvidence);
      if (!skills.length) return setError('No proposed skill could be verified against your CV evidence.');
      updated.skills = pendingMode === 'replace' ? [...new Set(skills)] : [...new Set([...cv.skills, ...skills])];
    }
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await api(`/resumes/${resume.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          title: resume.title,
          template: resume.template,
          accentColor: resume.accentColor,
          content: updated
        })
      });
      setCv(updated);
      setResume({ ...resume, content: updated });
      setSourceText(targetText(updated, target, experienceId, projectId));
      setPendingText(null);
      setPendingMode(null);
      returnToResumeEditor(resume);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return <div className="ai-writer-page">
    <div className="ai-writer-heading">
      <Link to={resumeId ? `/editor/${encodeURIComponent(resumeId)}?tab=${encodeURIComponent(EDITOR_TABS.has(requestedReturnTab) ? requestedReturnTab : 'summary')}` : '/resumes'} className="back-btn"><ArrowLeft size={15}/> Back to CV</Link>
      <div className="eyebrow"><span className="ej-brand-text">easyjob</span> · AI WRITING STUDIO</div>
      <h1>Write with evidence.</h1>
      <p className="muted">Generate, review and accept resume content without losing your original work.</p>
    </div>
    {error && <div className="alert error" role="alert">{error}</div>}
    {message && <div className="alert success" role="status">{message}</div>}
    {resumes.length === 0 ? <div className="empty-state"><div className="empty-icon"><FileText size={25}/></div><h3>Create a CV to begin.</h3><p>The writing assistant uses your saved resume as its factual source.</p><Link className="primary-btn" to="/">Go to resumes <ArrowRight size={15}/></Link></div> : <div className="ai-writer-layout">
      <section className="ai-writer-form">
        <div className="ai-writer-section-title"><span>01</span><div><h2>Choose what to write</h2><p>Select a CV, action and target section.</p></div></div>
        <label className="field"><span>Resume</span><select value={resumeId} onChange={e => setResumeId(e.target.value)}>{resumes.map(item => <option value={item.id} key={item.id}>{item.title}</option>)}</select></label>
        <div className="ai-writer-fields">
          <label className="field"><span>AI action</span><select value={action} onChange={e => chooseAction(e.target.value)}>{ACTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          <label className="field"><span>Target section</span><select value={target} onChange={e => chooseTarget(e.target.value)}><option value="summary">Professional summary</option><option value="experience">Work experience bullets</option><option value="project">Project description</option><option value="skills">Skills</option><option value="coverLetter">Cover letter</option></select></label>
        </div>
        {target === 'experience' && <label className="field"><span>Experience entry</span><select value={experienceId} onChange={e => { setExperienceId(e.target.value); setSourceText(targetText(cv, target, e.target.value, projectId)); setDraft(''); setDraftSkills([]); setImproveOptions([]); setPendingText(null); setPendingMode(null); setMessage(''); }}><option value="">Choose an experience</option>{cv.experience.map((item, index) => <option value={item.id} key={item.id}>{item.role || `Experience ${index + 1}`}{item.company ? ` · ${item.company}` : ''}</option>)}</select></label>}
        {target === 'project' && <label className="field"><span>Project</span><select value={projectId} onChange={e => { setProjectId(e.target.value); setSourceText(targetText(cv, target, experienceId, e.target.value)); setDraft(''); setDraftSkills([]); setImproveOptions([]); setPendingText(null); setPendingMode(null); setMessage(''); }}><option value="">Choose a project</option>{cv.projects.map((item, index) => <option value={item.id} key={item.id}>{item.name || `Project ${index + 1}`}</option>)}</select></label>}
        <label className="field"><span>{target === 'skills' ? 'Current CV evidence' : 'Source content'}</span><textarea rows="7" value={sourceText} onChange={e => setSourceText(e.target.value)} placeholder="Select or enter truthful resume content for the assistant to work with."/><small className="field-hint">Only the resume and experience evidence is treated as candidate fact.</small></label>
        {jobRequired && <label className="field"><span>Job description</span><textarea rows="6" value={jobDescription} onChange={e => setJobDescription(e.target.value)} placeholder="Paste the role description. It is context only, not evidence about you."/></label>}
        <div className="ai-writer-actions">
          <button type="button" className="primary-btn" onClick={() => generate(action, activeText, Boolean(draft))} disabled={busy}>{busy ? <LoaderCircle className="spin" size={16}/> : <Sparkles size={16}/>} {draft ? 'Regenerate' : 'Generate'}</button>
          <button type="button" className="secondary-btn" onClick={() => generate('improve', draft, true)} disabled={busy || !draft || (action === 'skills' && draftSkills.length === 0)}><WandSparkles size={15}/> Improve</button>
        </div>
        <p className="ai-writer-notice"><CircleHelp size={14}/> AI can make mistakes. Check every claim and edit the draft before accepting it.</p>
      </section>

      <section className="ai-writer-review">
        <div className="ai-writer-section-title"><span>02</span><div><h2>Review suggestion</h2><p>Your existing CV is not changed by generation.</p></div></div>
        {draftSkills.length > 0 && <div className="ai-skill-evidence">{draftSkills.map(item => <p key={`${item.skill}-${item.evidence}`}><strong>{item.skill}</strong><span>Evidence: {item.evidence}</span></p>)}</div>}
        {improveOptions.length > 0 && <div className="ai-improve-options" role="radiogroup" aria-label="Improved versions">
          {improveOptions.map(option => <button type="button" role="radio" aria-checked={draft === option.text} key={option.label + option.text} className={`ai-improve-option ${draft === option.text ? 'selected' : ''}`} onClick={() => { setDraft(option.text); setPendingText(null); setPendingMode(null); }}>
            <span className="ai-improve-label">{draft === option.text && <Check size={13}/>}{option.label}</span>
            <span className="ai-improve-text">{option.text}</span>
          </button>)}
        </div>}
        <label className="field"><span>Editable AI draft</span><textarea className="ai-draft" rows="12" value={draft} onChange={e => { setDraft(e.target.value); setPendingText(null); setPendingMode(null); }} placeholder="Generate a suggestion to review and edit it here."/></label>
        <div className="ai-writer-stage-actions">
          <button type="button" className="secondary-btn" onClick={stageReplace} disabled={!draft.trim() || (action === 'skills' && draftSkills.length === 0)}>Replace</button>
          <button type="button" className="secondary-btn" onClick={stageAppend} disabled={!draft.trim() || (action === 'skills' && draftSkills.length === 0)}>Append</button>
          <button type="button" className="icon-btn ai-undo" title="Undo staged changes" onClick={undoStage} disabled={pendingText === null}><RotateCcw size={15}/>Undo</button>
        </div>
        {pendingText !== null && <label className="field ai-pending-field"><span>Proposed resume content · edit before accepting</span><textarea rows="7" value={pendingText} onChange={e => setPendingText(e.target.value)}/></label>}
        <div className="ai-writer-final-actions">
          <button type="button" className="primary-btn" onClick={acceptSuggestion} disabled={busy || pendingText === null}>{busy ? <LoaderCircle className="spin" size={16}/> : <Check size={16}/>} Accept Suggestion</button>
          <button type="button" className="secondary-btn" onClick={rejectSuggestion} disabled={!draft && pendingText === null}><X size={15}/> Reject Suggestion</button>
        </div>
        <div className="ai-writer-privacy"><FileText size={15}/><span>Accepted changes are saved to your selected PostgreSQL CV. Other sections stay as they were.</span></div>
      </section>
    </div>}
  </div>;
}
