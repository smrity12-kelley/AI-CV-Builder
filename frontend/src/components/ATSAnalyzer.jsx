import React, { useEffect, useState } from 'react';
import { ArrowRight, Briefcase, Check, Clock3, FileSearch, FileText, GraduationCap, Info, LoaderCircle, Save, Sparkles, Target, Upload } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';
import ResumePreview from './ResumePreview';

function ScoreBar({ label, item }) {
  const score = item.score;
  return <div className="ats-score-row">
    <div className="ats-score-label"><strong>{label}</strong><span>{score === null ? 'Not enough data' : `${score}%`}</span></div>
    <div className="ats-bar" role="img" aria-label={`${label}: ${score === null ? 'not enough data' : `${score} percent`}`}><span style={{ width: `${score ?? 0}%` }}/></div>
    <small>{item.explanation}</small>
  </div>;
}

function KeywordList({ title, items, type }) {
  return <section className={`ats-keyword-group ${type}`}>
    <h3>{title}<span>{items.length}</span></h3>
    {items.length ? <div className="ats-keywords">{items.map(item => <span key={item}>{type === 'matched' && <Check size={12} />}{item}</span>)}</div> : <p className="muted">{type === 'matched' ? 'No matching terms detected yet.' : 'No missing terms in this category.'}</p>}
  </section>;
}

export default function ATSAnalyzer() {
  const nav = useNavigate();
  const [resumes, setResumes] = useState([]);
  const [history, setHistory] = useState([]);
  const [sourceMode, setSourceMode] = useState('saved');
  const [sourceId, setSourceId] = useState('');
  const [file, setFile] = useState(null);
  const [fileName, setFileName] = useState('');
  const [resumeText, setResumeText] = useState('');
  const [jobDescription, setJobDescription] = useState('');
  const [analysis, setAnalysis] = useState(null);
  const [tailoredContent, setTailoredContent] = useState(null);
  const [versionTitle, setVersionTitle] = useState('');
  const [savedVersions, setSavedVersions] = useState([]);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    api('/resumes').then(data => {
      setResumes(data.resumes);
      if (data.resumes.length) setSourceId(data.resumes[0].id);
      else setSourceMode('upload');
    }).catch(e => setError(e.message));
    api('/ats/analyses').then(data => setHistory(data.analyses)).catch(e => setError(e.message));
  }, []);

  async function extractFile() {
    if (!file) return setError('Choose a PDF or DOCX resume first.');
    setBusy('extracting');
    setError('');
    setMessage('');
    try {
      const formData = new FormData();
      formData.append('resume', file);
      const data = await api('/ats/extract', { method: 'POST', body: formData });
      setResumeText(data.extractedText);
      setFileName(data.fileName);
      setAnalysis(null);
      setTailoredContent(null);
      setMessage(data.truncated ? 'Text extracted (limited to the first 30,000 characters).' : 'Resume text extracted and ready for analysis.');
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  }

  async function analyze(e) {
    e.preventDefault();
    if (jobDescription.trim().length < 40) return setError('Paste a job description with at least 40 characters.');
    if (sourceMode === 'saved' && !sourceId) return setError('Choose a saved CV or upload a resume.');
    if (sourceMode === 'upload' && resumeText.length < 40) return setError('Upload and extract a PDF or DOCX resume before analysis.');
    setBusy('analyzing');
    setError('');
    setMessage('');
    setTailoredContent(null);
    setSavedVersions([]);
    try {
      const data = await api('/ats/analyze', {
        method: 'POST',
        body: JSON.stringify(sourceMode === 'saved' ? { resumeId: sourceId, jobDescription } : { resumeText, jobDescription })
      });
      setAnalysis(data.analysis);
      const inferredTitle = data.analysis.jobTitle.target || 'Target role';
      setVersionTitle(`Tailored for ${inferredTitle}`.slice(0, 160));
      const recent = await api('/ats/analyses');
      setHistory(recent.analyses);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  }

  async function loadAnalysis(id) {
    setBusy('history');
    setError('');
    setMessage('');
    try {
      const { analysis: saved } = await api(`/ats/analyses/${id}`);
      setAnalysis({ id: saved.id, createdAt: saved.createdAt, ...saved.result });
      setJobDescription(saved.jobDescription);
      setTailoredContent(saved.tailoredContent);
      setVersionTitle(`Tailored for ${saved.jobTitle || 'Target role'}`.slice(0, 160));
      if (saved.sourceResumeId) {
        setSourceMode('saved');
        setSourceId(saved.sourceResumeId);
      } else {
        setSourceMode('upload');
        setResumeText(saved.resumeText);
        setFileName('Previously uploaded resume');
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  }

  async function generateTailored() {
    if (!analysis?.id) return;
    setBusy('tailoring');
    setError('');
    setMessage('');
    try {
      const data = await api(`/ats/analyses/${analysis.id}/tailor`, { method: 'POST', body: JSON.stringify({}) });
      setTailoredContent(data.tailoredContent);
      setMessage('Tailored draft generated from existing resume evidence. Review it before saving.');
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  }

  async function saveVersion(e) {
    e.preventDefault();
    if (!tailoredContent || !analysis?.id) return;
    setBusy('saving');
    setError('');
    setMessage('');
    try {
      const data = await api(`/ats/analyses/${analysis.id}/versions`, {
        method: 'POST',
        body: JSON.stringify({ title: versionTitle })
      });
      setSavedVersions(value => [data.resume, ...value]);
      setMessage(`Saved "${data.resume.title}" as a separate CV. The original remains unchanged.`);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  }

  const score = analysis?.score;
  const scoreStyle = { '--ats-score': `${score ?? 0}%` };
  const breakdown = analysis?.scoreBreakdown;

  return <div className="ats-page">
    <div className="ats-heading">
      <div>
        <div className="eyebrow"><span className="ej-brand-text">easyjob</span> · FIND YOUR FIT</div>
        <h1>Find your fit.</h1>
        <p className="muted">Compare a resume with a role, see the evidence, and prepare a separate tailored draft.</p>
      </div>
      <div className="ats-heading-badge"><Target size={18}/><span>Evidence first<small>No guaranteed outcomes</small></span></div>
    </div>

    {error && <div className="alert error" role="alert">{error}</div>}
    {message && <div className="alert success" role="status">{message}</div>}

    <div className="ats-layout">
      <form className="ats-input-card" onSubmit={analyze}>
        <div className="ats-card-title"><div className="ats-step">01</div><div><h2>Your resume</h2><p>Choose an existing CV or upload a PDF/DOCX.</p></div></div>
        <div className="ats-source-toggle" role="tablist" aria-label="Resume source">
          <button type="button" className={sourceMode === 'saved' ? 'active' : ''} onClick={() => setSourceMode('saved')}>Saved CV</button>
          <button type="button" className={sourceMode === 'upload' ? 'active' : ''} onClick={() => setSourceMode('upload')}>Upload file</button>
        </div>
        {sourceMode === 'saved' ? <label className="field">
          <span>Select CV</span>
          <select value={sourceId} onChange={e => setSourceId(e.target.value)}>
            <option value="">Choose one of your CVs</option>
            {resumes.map(item => <option value={item.id} key={item.id}>{item.title}</option>)}
          </select>
        </label> : <div className="ats-upload">
          <label className="ats-dropzone">
            <Upload size={23}/>
            <strong>{file?.name || 'Choose a resume file'}</strong>
            <span>PDF or DOCX · up to 8 MB</span>
            <input type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={e => { setFile(e.target.files?.[0] || null); setResumeText(''); setAnalysis(null); setTailoredContent(null); setFileName(''); }}/>
          </label>
          <button className="secondary-btn" type="button" onClick={extractFile} disabled={busy === 'extracting' || !file}>
            {busy === 'extracting' ? <LoaderCircle className="spin" size={16}/> : <FileSearch size={16}/>} Extract text
          </button>
          {fileName && <p className="ats-file-status"><Check size={14}/> {fileName} · {resumeText.length.toLocaleString()} characters</p>}
          {resumeText && <details className="ats-extracted-text"><summary>Review extracted text</summary><pre>{resumeText}</pre></details>}
        </div>}

        <div className="ats-card-title job-title"><div className="ats-step">02</div><div><h2>Job description</h2><p>Paste the complete job posting for better comparison.</p></div></div>
        <label className="field"><span>Job description</span><textarea rows="9" maxLength="20000" value={jobDescription} onChange={e => setJobDescription(e.target.value)} placeholder="Paste responsibilities, qualifications and required skills…"/></label>
        <div className="ats-char-count">{jobDescription.length.toLocaleString()} / 20,000 characters</div>
        <button className="primary-btn full ats-analyze-btn" type="submit" disabled={busy === 'analyzing' || busy === 'extracting'}>
          {busy === 'analyzing' ? <LoaderCircle className="spin" size={17}/> : <Sparkles size={17}/>} Analyze job match
        </button>
        <p className="ats-privacy"><Info size={14}/> Your analysis is private to your account. Uploaded files are processed in memory and not stored as files.</p>
      </form>

      <section className="ats-history-card">
        <div className="ats-card-title"><div className="ats-icon-soft"><Clock3 size={17}/></div><div><h2>Recent analyses</h2><p>Open your saved comparisons.</p></div></div>
        {history.length ? <div className="ats-history-list">{history.map(item => <button key={item.id} onClick={() => loadAnalysis(item.id)} disabled={busy === 'history'}>
          <span className="history-icon"><FileText size={16}/></span><span className="history-copy"><strong>{item.jobTitle || 'Job description match'}</strong><small>{new Date(item.createdAt).toLocaleDateString()}</small></span>
          <b>{item.result?.score === null || item.result?.score === undefined ? '—' : `${item.result.score}%`}</b><ArrowRight size={15}/>
        </button>)}</div> : <div className="ats-history-empty"><FileSearch size={22}/><p>Your completed analyses will appear here.</p></div>}
      </section>
    </div>

    {analysis && <section className="ats-results">
      <div className="ats-results-heading"><div><div className="eyebrow">ANALYSIS REPORT</div><h2>{analysis.jobTitle.target || 'Job match results'}</h2><p className="muted">Compared against your resume using explicit text evidence.</p></div><span className="ats-report-date">{analysis.createdAt ? new Date(analysis.createdAt).toLocaleString() : 'Just now'}</span></div>
      <div className="ats-score-overview">
        <div className="ats-score-card"><div className="ats-gauge" style={scoreStyle}><div><strong>{score === null ? '—' : score}</strong><span>{score === null ? 'No score' : 'out of 100'}</span></div></div><div><h3>Compatibility estimate</h3><p>This is a transparent text-match estimate, not a score from an employer's ATS.</p></div></div>
        <div className="ats-category-card"><h3>Category breakdown</h3><ScoreBar label="Keywords" item={breakdown.keywords}/><ScoreBar label="Job title" item={breakdown.jobTitle}/><ScoreBar label="Experience" item={breakdown.experience}/><ScoreBar label="Education" item={breakdown.education}/></div>
      </div>
      <p className="ats-method"><Info size={15}/>{analysis.scoreMethod}</p>

      <div className="ats-comparison-grid">
        <article className="ats-panel"><div className="ats-card-title"><div className="ats-icon-soft"><Target size={17}/></div><div><h3>Keyword comparison</h3><p>Terms present in the job description.</p></div></div><div className="ats-keyword-columns"><KeywordList title="Matched" items={analysis.keywords.matched} type="matched"/><KeywordList title="Missing" items={analysis.keywords.missing} type="missing"/></div></article>
        <article className="ats-panel"><div className="ats-card-title"><div className="ats-icon-soft"><Briefcase size={17}/></div><div><h3>Relevant skills</h3><p>Known skill phrases compared literally.</p></div></div><div className="ats-skill-summary"><div><strong>{analysis.skills.matched.length}</strong><span>matched</span></div><div><strong>{analysis.skills.missing.length}</strong><span>not found</span></div></div><div className="ats-skill-list">{[...analysis.skills.matched.map(skill => ({ skill, matched: true })), ...analysis.skills.missing.map(skill => ({ skill, matched: false }))].map(({ skill, matched }) => <div key={skill} className={matched ? 'matched' : 'missing'}><span>{matched ? <Check size={14}/> : <span className="ats-minus">−</span>}{skill}</span><b>{matched ? 'Found' : 'Not found'}</b></div>)}</div>{!analysis.skills.matched.length&&!analysis.skills.missing.length&&<p className="muted">No recognized skills were explicitly identified in the posting.</p>}</article>
        <article className="ats-panel ats-evidence-panel"><div className="ats-card-title"><div className="ats-icon-soft"><GraduationCap size={17}/></div><div><h3>Experience & education</h3><p>Only explicit requirements and evidence are compared.</p></div></div><div className="ats-evidence-row"><span>Job title</span><strong>{analysis.jobTitle.candidate || 'Not detected'} <ArrowRight size={13}/> {analysis.jobTitle.target || 'Not detected'}</strong></div><div className="ats-evidence-row"><span>Experience</span><strong>{analysis.experience.candidateYears === null ? 'Not detected' : `${analysis.experience.candidateYears} years`} <ArrowRight size={13}/> {analysis.experience.requiredYears === null ? 'No stated minimum' : `${analysis.experience.requiredYears}+ years required`}</strong></div><div className="ats-evidence-row"><span>Education terms</span><strong>{analysis.education.matched.length ? analysis.education.matched.join(', ') : 'No matching explicit term'}</strong></div></article>
        <article className="ats-panel ats-recommendations"><div className="ats-card-title"><div className="ats-icon-soft"><Sparkles size={17}/></div><div><h3>Actionable recommendations</h3><p>Use only changes that accurately reflect your background.</p></div></div><ul>{analysis.recommendations.map((item, index) => <li key={index}><span>{index + 1}</span>{item}</li>)}</ul></article>
      </div>

      <div className="ats-tailor-card"><div><div className="eyebrow">NEXT STEP</div><h2>Create a job-specific CV version</h2><p>Build a separate, editable copy. Your original CV will not be changed. Unsupported facts and skills are excluded.</p></div><button className="primary-btn" onClick={generateTailored} disabled={busy === 'tailoring'}>{busy === 'tailoring' ? <LoaderCircle className="spin" size={16}/> : <Sparkles size={16}/>} Generate tailored draft</button></div>
      {tailoredContent && <div className="ats-tailored-result">
        <div className="ats-tailored-heading"><div><h3>Tailored draft preview</h3><p>Review the order and source-backed content before saving.</p></div><span className="ats-grounded"><Check size={14}/> Facts checked against source text</span></div>
        <div className="ats-tailored-grid"><div className="ats-tailored-preview"><ResumePreview cv={tailoredContent} template="ats" accent="#176b63"/></div><form className="ats-save-form" onSubmit={saveVersion}><label className="field"><span>New CV name</span><input required maxLength="160" value={versionTitle} onChange={e => setVersionTitle(e.target.value)} /></label><button className="primary-btn full" disabled={busy === 'saving'}>{busy === 'saving' ? <LoaderCircle className="spin" size={16}/> : <Save size={16}/>} Save as a new CV</button><small>Each save creates a new version and keeps the original unchanged.</small>{savedVersions.map(item => <button className="ats-open-version" type="button" key={item.id} onClick={() => nav(`/editor/${item.id}`)}>Open {item.title} <ArrowRight size={14}/></button>)}</form></div>
      </div>}
      <div className="ats-disclaimer"><Info size={15}/>{analysis.scoreLabel}. ATS products use different parsing and ranking rules; this report cannot predict screening or guarantee selection.</div>
    </section>}
  </div>;
}
