import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowRight, Briefcase, CheckCircle2, Code2, Download, Eye, FileText, GraduationCap, LoaderCircle, Palette, Plus, Save, Sparkles, Trash2, UserRound, WandSparkles } from 'lucide-react';
import { api } from '../api';
import { blankCV, makeEducation, makeExperience, makeProject, templates } from '../data';
import { countryName, normalizeCountryCode, resumeCountryOptions, validateResumeContent } from '../resumeValidation';
import ResumePreview from './ResumePreview';
import { Autocomplete, MonthPicker } from './FormControls';
import { INDIAN_CITIES } from '../lookups/indianCities';
import { INDIAN_COLLEGES } from '../lookups/indianColleges';
import { initialFileName, validateFileName } from '../fileName';
import { boldShortcut } from '../richText';
import Shell from './Shell';
import './ResumeValidation.css';

const EDITOR_TAB_ORDER = ['personal', 'summary', 'experience', 'education', 'projects', 'skills', 'coverLetter', 'design'];
const WORK_LOCATIONS = ['Remote', 'Hybrid', ...INDIAN_CITIES];

// `group` renders a <div> for controls that are not a single native input (the month picker).
const BOLD_HINT = 'Tip: select words and press Ctrl+B (⌘B on Mac) to make them bold.';

function Field({ label, children, wide = false, error, group = false, className = '', hint = '' }) {
  const Tag = group ? 'div' : 'label';
  return <Tag className={`field ${wide ? 'wide' : ''} ${group ? 'field-group' : ''} ${error ? 'field-invalid' : ''} ${className}`}>
    <span>{label}</span>
    {children}
    {error ? <small className="field-error" role="alert">{error}</small> : hint && <small className="field-hint">{hint}</small>}
  </Tag>;
}

function queueResumeSave(id, payload, queue, onSaved, onError) {
  const request = queue.current.catch(() => {}).then(() => api(`/resumes/${id}`, { method: 'PUT', body: JSON.stringify(payload) }));
  queue.current = request;
  request.then(onSaved).catch(onError);
}

export default function Editor({ user, onLogout }) {
  const { id } = useParams();
  const nav = useNavigate();
  const [searchParams] = useSearchParams();
  const initialTab = searchParams.get('tab');
  const [cv, setCv] = useState(blankCV);
  const [title, setTitle] = useState('My CV');
  const [template, setTemplate] = useState('modern');
  const [accent, setAccent] = useState('#2563eb');
  const [design, setDesign] = useState({ font: 'Arial, sans-serif', spacing: 'standard', layout: 'single' });
  const [skillsText, setSkillsText] = useState('');
  const [certificationsText, setCertificationsText] = useState('');
  const [languagesText, setLanguagesText] = useState('');
  const [loadedFor, setLoadedFor] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [tab, setTab] = useState(() => EDITOR_TAB_ORDER.includes(initialTab) ? initialTab : 'personal');
  const [error, setError] = useState('');
  const [validationErrors, setValidationErrors] = useState([]);
  const [aiText, setAiText] = useState('');
  const [aiAction, setAiAction] = useState('summary');
  const [showAI, setShowAI] = useState(false);
  const [mobilePreview, setMobilePreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [fileDialog, setFileDialog] = useState(null); // { name, error } while the save dialog is open
  const saveTimer = useRef(null);
  const saveQueue = useRef(Promise.resolve());
  const saveRevision = useRef(0);
  const skipAutoSave = useRef(true);

  useEffect(() => {
    setLoadedFor(null);
    setLoadError('');
    setError('');
    skipAutoSave.current = true;
    api(`/resumes/${id}`).then(({ resume }) => {
      const { design: storedDesign, ...content } = resume.content || {};
      const loadedDesign = { font: 'Arial, sans-serif', spacing: 'standard', layout: 'single', ...storedDesign };
      const personal = { ...blankCV.personal, ...content.personal };
      const oldLocation = String(personal.location || '');
      if (!personal.city && oldLocation) personal.city = oldLocation.split(',')[0].trim();
      personal.country = normalizeCountryCode(personal.country || oldLocation.split(',').slice(1).join(',').trim());
      const nextCv = { ...blankCV, ...content, design: loadedDesign, personal };
      setTitle(resume.title);
      setTemplate(resume.template);
      setAccent(String(resume.accentColor || '').toLowerCase() === '#6558d3' ? '#2563eb' : resume.accentColor || '#2563eb');
      setDesign(loadedDesign);
      setCv(nextCv);
      setSkillsText((nextCv.skills || []).join(', '));
      setCertificationsText((nextCv.certifications || []).join('\n'));
      setLanguagesText((nextCv.languages || []).join(', '));
      setValidationErrors([]);
      setLoadedFor(id);
    }).catch(e => setLoadError(e.message));
    return () => clearTimeout(saveTimer.current);
  }, [id]);

  const update = (key, value) => setCv(v => ({ ...v, [key]: value }));
  const updatePersonal = (key, value) => setCv(v => {
    const personal = { ...v.personal, [key]: value };
    if (key === 'city' || key === 'country') {
      personal.location = [personal.city, countryName(personal.country)].filter(Boolean).join(', ');
    }
    return { ...v, personal };
  });

  function updateDesign(key, value) {
    setDesign(v => ({ ...v, [key]: value }));
    setCv(v => ({ ...v, design: { ...v.design, [key]: value } }));
  }

  function currentPayload(nextTitle = title) {
    return { title: nextTitle, template, accentColor: accent, content: { ...cv, design } };
  }

  function handleSaveResult(revision, onSaved) {
    return {
      saved: () => {
        if (revision === saveRevision.current) {
          setSaving(false);
          setNotice('All changes saved');
          setValidationErrors([]);
          onSaved?.();
        }
      },
      failed: e => {
        if (revision === saveRevision.current) {
          setSaving(false);
          setNotice('Save failed');
          setError(e.message);
        }
      }
    };
  }

  function save(continueToNext = false, nextTitle = title) {
    if (loadedFor !== id) return;
    clearTimeout(saveTimer.current);
    const problems = validateResumeContent(cv);
    setValidationErrors(problems);
    if (problems.length) {
      setSaving(false);
      setError(problems.map(item => item.message).join(' '));
      setNotice('Changes not saved');
      return;
    }
    const revision = ++saveRevision.current;
    setError('');
    setNotice('Saving changes…');
    setSaving(true);
    const nextTab = EDITOR_TAB_ORDER[EDITOR_TAB_ORDER.indexOf(tab) + 1];
    const result = handleSaveResult(revision, continueToNext && nextTab ? () => setTab(nextTab) : undefined);
    queueResumeSave(id, currentPayload(nextTitle), saveQueue, result.saved, result.failed);
  }

  // Back goes to the previous section (autosave keeps your edits); from the first section it returns to My resumes.
  function goBack() {
    const previous = EDITOR_TAB_ORDER[EDITOR_TAB_ORDER.indexOf(tab) - 1];
    if (previous) setTab(previous);
    else nav('/resumes');
  }

  function openSaveDialog() {
    if (loadedFor !== id) return;
    setFileDialog({ name: initialFileName(title, cv.personal.fullName), error: '' });
  }

  function confirmSaveDialog(event) {
    event.preventDefault();
    const name = fileDialog.name.trim().replace(/\.pdf$/i, '');
    const problem = validateFileName(name);
    if (problem) return setFileDialog({ ...fileDialog, error: problem });
    setFileDialog(null);
    setTitle(name);
    save(false, name);
  }

  useEffect(() => {
    if (loadedFor !== id) return;
    if (skipAutoSave.current) {
      skipAutoSave.current = false;
      return;
    }
    clearTimeout(saveTimer.current);
    const revision = ++saveRevision.current;
    const payload = { title, template, accentColor: accent, content: { ...cv, design } };
    setNotice('Unsaved changes');
    saveTimer.current = setTimeout(() => {
      const problems = validateResumeContent(payload.content);
      setValidationErrors(problems);
      if (problems.length) {
        setSaving(false);
        setNotice('Complete required details to save');
        setError(problems.map(item => item.message).join(' '));
        return;
      }
      setError('');
      setNotice('Saving changes…');
      setSaving(true);
      const result = handleSaveResult(revision);
      queueResumeSave(id, payload, saveQueue, result.saved, result.failed);
    }, 850);
    return () => clearTimeout(saveTimer.current);
  }, [id, loadedFor, title, template, accent, cv, design]);

  function aiGenerate() {
    try {
      sessionStorage.setItem('forma_ai_seed', JSON.stringify({ resumeId: id, action: aiAction, text: aiText }));
    } catch {
      setError('Could not pass the draft to the Writing Studio. Please copy the text and retry.');
      return;
    }
    setShowAI(false);
    nav(`/ai-writer?resume=${encodeURIComponent(id)}&action=${encodeURIComponent(aiAction)}&returnTab=${encodeURIComponent(tab)}`);
  }

  async function download() {
    try {
      const { downloadCV } = await import('../pdf.js');
      downloadCV(cv, accent, design, template, title);
    } catch (e) {
      setError(`PDF export failed: ${e instanceof Error ? e.message : 'Please try again.'}`);
    }
  }

  const fieldError = path => validationErrors.find(item => item.path === path)?.message || '';
  // Indian city suggestions when India (or no country yet) is selected; other countries get a plain field.
  const personalCityOptions = useMemo(() => (!cv.personal.country || cv.personal.country === 'IN' ? INDIAN_CITIES : []), [cv.personal.country]);
  const setExperience = (itemId, patch) => update('experience', cv.experience.map(y => y.id === itemId ? { ...y, ...patch } : y));
  const setEducation = (itemId, patch) => update('education', cv.education.map(y => y.id === itemId ? { ...y, ...patch } : y));
  const validateOnBlur = () => setValidationErrors(validateResumeContent(cv));
  const handleSkillsChange = raw => { setSkillsText(raw); update('skills', raw.split(',').map(x => x.trim()).filter(Boolean)); };
  const handleCertificationsChange = raw => { setCertificationsText(raw); update('certifications', raw.split(/\r?\n/).map(x => x.trim()).filter(Boolean)); };
  const handleLanguagesChange = raw => { setLanguagesText(raw); update('languages', raw.split(',').map(x => x.trim()).filter(Boolean)); };

  const tabs = [
    ['personal', UserRound, 'Personal'], ['summary', FileText, 'Summary'], ['experience', Briefcase, 'Experience'],
    ['education', GraduationCap, 'Education'], ['projects', Code2, 'Projects'], ['skills', Sparkles, 'Skills'],
    ['coverLetter', FileText, 'Cover letter'], ['design', Palette, 'Design']
  ];

  if (loadError) {
    return <Shell user={user} onLogout={onLogout}>
      <div className="empty-state">
        <div className="empty-icon"><FileText size={28}/></div>
        <h3>Could not open this CV.</h3>
        <p>{loadError}</p>
        <button className="primary-btn" onClick={() => nav('/resumes')}>Back to my resumes</button>
      </div>
    </Shell>;
  }

  return <Shell user={user} onLogout={onLogout}>
    <div className="editor-top">
      <button className="back-btn" onClick={() => nav('/resumes')}><ArrowRight className="back-arrow" size={16}/> My resumes</button>
      <div className="editor-title">
        <input value={title} onChange={e => setTitle(e.target.value)} aria-label="File name" title="File name, also used for the PDF download"/>
        <span className="save-state">{notice && <><CheckCircle2 size={14}/>{notice}</>}</span>
      </div>
      <div className="editor-actions">
        <button className="secondary-btn" onClick={() => setMobilePreview(!mobilePreview)}><Eye size={16}/> Preview</button>
        <button className="secondary-btn" onClick={download}><Download size={16}/> PDF</button>
        <button className="primary-btn" onClick={openSaveDialog} disabled={saving}>{saving ? <LoaderCircle className="spin" size={16}/> : <Save size={16}/>} Save</button>
      </div>
    </div>
    {error && <div className="alert error" role="alert">{error}</div>}
    <div className={`editor-layout ${mobilePreview ? 'preview-focus' : ''}`}>
      <section className="editor-panel">
        <div className="editor-intro">
          <div className="eyebrow">CV EDITOR</div>
          <h1>Build your story.</h1>
          <p className="muted">Add the details that make your experience yours.</p>
        </div>
        <div className="editor-tabs">
          {tabs.map(([key, Icon, label]) => <button key={key} className={tab === key ? 'active' : ''} onClick={() => setTab(key)}><Icon size={16}/>{label}</button>)}
        </div>
        <div className="form-content">
          {tab === 'personal' && <>
            <div className="form-section-title"><h2>Personal details</h2><p>Required information is validated before saving your CV.</p></div>
            <div className="form-grid">
              <Field label="Full name *" error={fieldError('personal.fullName')}><input required value={cv.personal.fullName} onChange={e => updatePersonal('fullName', e.target.value)} onBlur={validateOnBlur} aria-invalid={Boolean(fieldError('personal.fullName'))} placeholder="Your full name"/></Field>
              <Field label="Professional title *" error={fieldError('personal.headline')}><input required value={cv.personal.headline} onChange={e => updatePersonal('headline', e.target.value)} onBlur={validateOnBlur} aria-invalid={Boolean(fieldError('personal.headline'))} placeholder="e.g. Full-Stack Developer"/></Field>
              <Field label="Email *" error={fieldError('personal.email')}><input type="email" required value={cv.personal.email} onChange={e => updatePersonal('email', e.target.value)} onBlur={validateOnBlur} aria-invalid={Boolean(fieldError('personal.email'))} placeholder="you@example.com"/></Field>
              <Field label="Phone number *" error={fieldError('personal.phone')}><input type="tel" required autoComplete="tel-national" value={cv.personal.phone} onChange={e => updatePersonal('phone', e.target.value)} onBlur={validateOnBlur} aria-invalid={Boolean(fieldError('personal.phone'))} placeholder="Phone number for selected country"/></Field>
              <Field label="Country *" error={fieldError('personal.country')}><select required value={cv.personal.country} onChange={e => updatePersonal('country', e.target.value)} onBlur={validateOnBlur} aria-invalid={Boolean(fieldError('personal.country'))}><option value="">Select a country</option>{resumeCountryOptions.map(item => <option key={item.code} value={item.code}>{item.name}</option>)}</select></Field>
              <Field label="City *" error={fieldError('personal.city')}><Autocomplete required options={personalCityOptions} value={cv.personal.city} onChange={value => updatePersonal('city', value)} onBlur={validateOnBlur} invalid={Boolean(fieldError('personal.city'))} placeholder="Start typing your city"/></Field>
              <Field label="LinkedIn URL *" error={fieldError('personal.linkedin')}><input type="url" required value={cv.personal.linkedin} onChange={e => updatePersonal('linkedin', e.target.value)} onBlur={validateOnBlur} aria-invalid={Boolean(fieldError('personal.linkedin'))} placeholder="https://linkedin.com/in/username"/></Field>
              <Field label="GitHub URL (optional)" error={fieldError('personal.github') || fieldError('personal.links')}><input type="url" value={cv.personal.github} onChange={e => updatePersonal('github', e.target.value)} onBlur={validateOnBlur} aria-invalid={Boolean(fieldError('personal.github') || fieldError('personal.links'))} placeholder="https://github.com/username"/></Field>
              <Field label="Portfolio URL (optional)" error={fieldError('personal.website')}><input type="url" value={cv.personal.website} onChange={e => updatePersonal('website', e.target.value)} onBlur={validateOnBlur} aria-invalid={Boolean(fieldError('personal.website'))} placeholder="https://yourportfolio.com"/></Field>
            </div>
            <div className="personal-links-help">At least one valid GitHub or Portfolio URL is required. You may provide both.</div>
          </>}
          {tab === 'summary' && <>
            <div className="form-section-title"><h2>Professional summary</h2><p>A short introduction that connects your strengths to the role.</p></div>
            <Field label="Your summary" wide hint={BOLD_HINT}><textarea rows="8" value={cv.summary} onKeyDown={boldShortcut(value => update('summary', value))} onChange={e => update('summary', e.target.value)} placeholder="Write 3–4 lines about your experience, strengths and the kind of work you do."/></Field>
            <button className="ai-btn" onClick={() => { setAiAction('summary'); setAiText(cv.summary || [cv.personal.headline, cv.personal.fullName].filter(Boolean).join(' — ')); setShowAI(true); }}><WandSparkles size={16}/> Write with AI</button>
          </>}
          {tab === 'coverLetter' && <>
            <div className="form-section-title"><h2>Cover letter</h2><p>Keep this separate from your CV content and tailor it to each application.</p></div>
            <Field label="Cover letter draft" wide><textarea rows="14" value={cv.coverLetter || ''} onKeyDown={boldShortcut(value => update('coverLetter', value))} onChange={e => update('coverLetter', e.target.value)} placeholder="Use the AI Writing Studio to create a role-specific draft, then review and edit it here."/></Field>
            <Link className="ai-btn" to={`/ai-writer?resume=${encodeURIComponent(id)}&action=coverLetter&returnTab=${encodeURIComponent(tab)}`}><WandSparkles size={16}/> Open AI Writing Studio</Link>
          </>}
          {tab === 'experience' && <>
            <div className="form-section-title row-between"><div><h2>Work experience</h2><p>Focus on what you did and the impact you can support.</p></div><button className="small-add" onClick={() => update('experience', [...cv.experience, makeExperience()])}><Plus size={15}/> Add role</button></div>
            {cv.experience.map((x, i) => <div className="repeat-card" key={x.id}>
              <div className="repeat-head"><strong>Experience {i + 1}</strong><button className="icon-btn" onClick={() => update('experience', cv.experience.filter(y => y.id !== x.id))}><Trash2 size={15}/></button></div>
              <div className="form-grid">
                <Field label="Job title"><input value={x.role} onChange={e => update('experience', cv.experience.map(y => y.id === x.id ? { ...y, role: e.target.value } : y))} placeholder="Frontend Developer"/></Field>
                <Field label="Company"><input value={x.company} onChange={e => update('experience', cv.experience.map(y => y.id === x.id ? { ...y, company: e.target.value } : y))} placeholder="Company name"/></Field>
                <Field label="Location"><Autocomplete options={WORK_LOCATIONS} value={x.location} onChange={value => setExperience(x.id, { location: value })} placeholder="City, Remote or Hybrid"/></Field>
                <Field group label="Start date" error={fieldError(`experience.${x.id}.startDate`)}><MonthPicker ariaLabel={`Start date, experience ${i + 1}`} value={x.startDate} invalid={Boolean(fieldError(`experience.${x.id}.startDate`))} onChange={value => setExperience(x.id, { startDate: value })}/></Field>
                <Field group label="End date" error={fieldError(`experience.${x.id}.endDate`)}><MonthPicker ariaLabel={`End date, experience ${i + 1}`} disabled={x.current} placeholder={x.current ? 'Present' : 'Select month'} value={x.endDate} invalid={Boolean(fieldError(`experience.${x.id}.endDate`))} onChange={value => setExperience(x.id, { endDate: value })}/></Field>
                <Field label="Currently working here" className="field-check"><input type="checkbox" checked={x.current} onChange={e => setExperience(x.id, { current: e.target.checked, endDate: e.target.checked ? '' : x.endDate })}/></Field>
              </div>
              <Field label="Key responsibilities / achievements" wide hint={BOLD_HINT}><textarea rows="4" value={x.bullets.join('\n')} onKeyDown={boldShortcut(value => setExperience(x.id, { bullets: value.split('\n') }))} onChange={e => update('experience', cv.experience.map(y => y.id === x.id ? { ...y, bullets: e.target.value.split('\n') } : y))} placeholder="One point per line. Keep achievements factual."/></Field>
              <button className="ai-btn" onClick={() => { setAiAction('bullets'); setAiText(x.bullets.join('\n')); setShowAI(true); }}><WandSparkles size={15}/> Improve bullets with AI</button>
            </div>)}
            {cv.experience.length === 0 && <div className="inline-empty">No work experience added. If you are a fresher, focus on projects, internships and education instead.</div>}
          </>}
          {tab === 'education' && <>
            <div className="form-section-title row-between"><div><h2>Education</h2><p>Add your degrees, courses or relevant academic details.</p></div><button className="small-add" onClick={() => update('education', [...cv.education, makeEducation()])}><Plus size={15}/> Add education</button></div>
            {cv.education.length > 1 && <div className="inline-hint">Your preview and PDF list the highest degree first. A future end date shows as “Pursuing”.</div>}
            {cv.education.map((x, i) => <div className="repeat-card" key={x.id}>
              <div className="repeat-head"><strong>Education {i + 1}</strong><button className="icon-btn" onClick={() => update('education', cv.education.filter(y => y.id !== x.id))}><Trash2 size={15}/></button></div>
              <div className="form-grid">
                <Field label="Degree / Course"><input value={x.degree} onChange={e => update('education', cv.education.map(y => y.id === x.id ? { ...y, degree: e.target.value } : y))} placeholder="BCA, MCA, B.Tech…"/></Field>
                <Field label="Institution"><Autocomplete options={INDIAN_COLLEGES} limit={10} value={x.school} onChange={value => setEducation(x.id, { school: value })} placeholder="Search your college or university"/></Field>
                <Field label="Location"><Autocomplete options={INDIAN_CITIES} value={x.location} onChange={value => setEducation(x.id, { location: value })} placeholder="City"/></Field>
                <Field group label="Start date" error={fieldError(`education.${x.id}.startDate`)}><MonthPicker ariaLabel={`Start date, education ${i + 1}`} value={x.startDate} invalid={Boolean(fieldError(`education.${x.id}.startDate`))} onChange={value => setEducation(x.id, { startDate: value })}/></Field>
                <Field group label="End date (or expected)" error={fieldError(`education.${x.id}.endDate`)}><MonthPicker ariaLabel={`End date, education ${i + 1}`} value={x.endDate} invalid={Boolean(fieldError(`education.${x.id}.endDate`))} onChange={value => setEducation(x.id, { endDate: value })}/></Field>
              </div>
              <Field label="Additional details" wide><textarea rows="2" value={x.details} onKeyDown={boldShortcut(value => setEducation(x.id, { details: value }))} onChange={e => update('education', cv.education.map(y => y.id === x.id ? { ...y, details: e.target.value } : y))} placeholder="CGPA, honours, relevant coursework (optional)"/></Field>
            </div>)}
          </>}
          {tab === 'projects' && <>
            <div className="form-section-title row-between"><div><h2>Projects</h2><p>Show practical work, personal projects and open-source contributions.</p></div><button className="small-add" onClick={() => update('projects', [...cv.projects, makeProject()])}><Plus size={15}/> Add project</button></div>
            {cv.projects.map((x, i) => <div className="repeat-card" key={x.id}>
              <div className="repeat-head"><strong>Project {i + 1}</strong><button className="icon-btn" onClick={() => update('projects', cv.projects.filter(y => y.id !== x.id))}><Trash2 size={15}/></button></div>
              <Field label="Project name"><input value={x.name} onChange={e => update('projects', cv.projects.map(y => y.id === x.id ? { ...y, name: e.target.value } : y))} placeholder="Project title"/></Field>
              <Field label="Project link"><input value={x.link} onChange={e => update('projects', cv.projects.map(y => y.id === x.id ? { ...y, link: e.target.value } : y))} placeholder="GitHub / live demo URL"/></Field>
              <Field label="Description" wide hint={BOLD_HINT}><textarea rows="3" value={x.description} onKeyDown={boldShortcut(value => update('projects', cv.projects.map(y => y.id === x.id ? { ...y, description: value } : y)))} onChange={e => update('projects', cv.projects.map(y => y.id === x.id ? { ...y, description: e.target.value } : y))} placeholder="What problem does it solve? What did you build and with which technologies?"/></Field>
            </div>)}
          </>}
          {tab === 'skills' && <>
            <div className="form-section-title"><h2>Skills & certifications</h2><p>Use clear, relevant keywords. Separate items with commas.</p></div>
            <Field label="Skills" wide error={fieldError('skills')}><textarea rows="4" value={skillsText} onChange={e => handleSkillsChange(e.target.value)} onBlur={() => { setSkillsText((cv.skills || []).join(', ')); validateOnBlur(); }} placeholder="React.js, Node.js, PostgreSQL, JavaScript, REST APIs"/></Field>
            <Field label="Certifications (one per line)" wide error={fieldError('certifications')}><textarea rows="3" value={certificationsText} onChange={e => handleCertificationsChange(e.target.value)} onBlur={() => { setCertificationsText((cv.certifications || []).join('\n')); validateOnBlur(); }} placeholder="Certification name — Issuer"/></Field>
            <Field label="Languages (comma separated)" wide><input value={languagesText} onChange={e => handleLanguagesChange(e.target.value)} onBlur={() => setLanguagesText((cv.languages || []).join(', '))} placeholder="English, Hindi"/></Field>
          </>}
          {tab === 'design' && <>
            <div className="form-section-title"><h2>Choose your style</h2><p>Pick a layout that fits your industry and personality.</p></div>
            <div className="template-grid">
              {templates.map(t => <button key={t.id} className={`template-option ${template === t.id ? 'selected' : ''}`} onClick={() => setTemplate(t.id)}><div className={`template-thumb thumb-${t.style}`}><i/><i/><i/><i/><i/></div><strong>{t.name}</strong><small>{t.tag}</small>{template === t.id && <CheckCircle2 size={16}/>}</button>)}
            </div>
            <div className="design-controls">
              <Field label="Font family"><select value={design.font} onChange={e => updateDesign('font', e.target.value)}><option value="Arial, sans-serif">Arial</option><option value="Georgia, serif">Georgia</option><option value="'Trebuchet MS', sans-serif">Trebuchet MS</option><option value="'Courier New', monospace">Courier New</option></select></Field>
              <Field label="Spacing"><select value={design.spacing} onChange={e => updateDesign('spacing', e.target.value)}><option value="compact">Compact</option><option value="standard">Standard</option><option value="relaxed">Relaxed</option></select></Field>
              <Field label="Page layout"><select value={design.layout} onChange={e => updateDesign('layout', e.target.value)}><option value="single">Single column</option><option value="two-column">Two columns</option></select></Field>
            </div>
            <div className="color-pick">
              <div><strong>Accent colour</strong><small>Used for headings and details.</small></div>
              <div className="swatches">{['#2563eb', '#1d4ed8', '#0ea5e9', '#059669', '#334155', '#0f172a'].map(c => <button aria-label={`Choose ${c}`} key={c} className={accent === c ? 'chosen' : ''} style={{ background: c }} onClick={() => setAccent(c)}/>)}</div>
              <label className="custom-color">Custom<input type="color" value={accent} aria-label="Custom accent colour" onChange={e => setAccent(e.target.value)}/></label>
            </div>
          </>}
        </div>
        <div className="editor-bottom">
          <span className="muted">Changes save automatically. Save to continue to the next section.</span>
          <div className="editor-bottom-actions">
            <button type="button" className="secondary-btn" onClick={goBack}><ArrowRight className="back-arrow" size={16}/> {tab === EDITOR_TAB_ORDER[0] ? 'My resumes' : 'Back'}</button>
            <button className="primary-btn" onClick={() => save(true)} disabled={saving}>{saving ? <LoaderCircle className="spin" size={16}/> : <Save size={16}/>} {tab === 'design' ? 'Save changes' : 'Save & continue'}</button>
          </div>
        </div>
      </section>
      <aside className="preview-panel">
        <div className="preview-toolbar"><div><strong>Live preview</strong><small>Updates as you type</small></div><span className="ats-tag">{template === 'ats' || template === 'dublin' ? 'ATS friendly' : 'Live design'}</span></div>
        <div className="preview-canvas"><ResumePreview cv={cv} template={template} accent={accent}/></div>
        <div className="preview-footer"><span><Eye size={14}/> Preview only</span><button className="download-link" onClick={download}><Download size={14}/> Download PDF</button></div>
      </aside>
    </div>
    {fileDialog && <div className="modal-backdrop" onClick={() => setFileDialog(null)}>
      <form className="ai-modal ej-filename-modal" role="dialog" aria-modal="true" aria-labelledby="save-dialog-title" onClick={e => e.stopPropagation()} onSubmit={confirmSaveDialog} onKeyDown={e => { if (e.key === 'Escape') setFileDialog(null); }}>
        <div className="modal-head">
          <div className="ai-icon"><Save size={20}/></div>
          <div><h2 id="save-dialog-title">Save your resume</h2><p>This name appears on your dashboard and is used for the PDF.</p></div>
          <button type="button" className="icon-btn" aria-label="Close" onClick={() => setFileDialog(null)}>×</button>
        </div>
        <label className={`field ${fileDialog.error ? 'field-invalid' : ''}`}>
          <span>File name</span>
          <div className="ej-filename-input">
            <input autoFocus onFocus={e => e.target.select()} maxLength={140} value={fileDialog.name} aria-invalid={Boolean(fileDialog.error)} aria-describedby="file-name-help" onChange={e => setFileDialog({ name: e.target.value, error: fileDialog.error ? validateFileName(e.target.value.replace(/\.pdf$/i, '')) : '' })} placeholder="FirstName_LastName_Resume"/>
            <em>.pdf</em>
          </div>
          {fileDialog.error ? <small className="field-error" role="alert">{fileDialog.error}</small> : <small className="field-hint" id="file-name-help">Letters, numbers, spaces, - and _ work well. Avoid / \ : * ? " &lt; &gt; |</small>}
        </label>
        <div className="ej-filename-actions">
          <button type="button" className="secondary-btn" onClick={() => setFileDialog(null)}>Cancel</button>
          <button type="submit" className="primary-btn"><Save size={16}/> Save resume</button>
        </div>
      </form>
    </div>}
    {showAI && <div className="modal-backdrop" onClick={() => setShowAI(false)}>
      <div className="ai-modal" onClick={e => e.stopPropagation()}>
        <div className="modal-head">
          <div className="ai-icon"><Sparkles size={20}/></div>
          <div><h2>AI writing assistant</h2><p>Improve your wording without inventing achievements.</p></div>
          <button className="icon-btn" onClick={() => setShowAI(false)}>×</button>
        </div>
        <label className="field"><span>What should AI help with?</span><select value={aiAction} onChange={e => setAiAction(e.target.value)}><option value="summary">Professional summary</option><option value="enhance">Enhance existing content</option><option value="bullets">Rewrite experience bullets</option><option value="coverLetter">Cover letter</option></select></label>
        <label className="field"><span>Your content</span><textarea rows="7" value={aiText} onChange={e => setAiText(e.target.value)} placeholder="Paste your real experience and responsibilities here…"/></label>
        <div className="ai-disclaimer">AI uses only the information you provide. Review all suggestions before adding them to your CV.</div>
        <button className="primary-btn full" onClick={aiGenerate}><Sparkles size={16}/> Generate suggestion</button>
      </div>
    </div>}
  </Shell>;
}
