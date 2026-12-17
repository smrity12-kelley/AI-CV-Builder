import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, BookOpenCheck, Check, Circle, LoaderCircle, RefreshCw, Target } from 'lucide-react';
import { api } from '../api';

export default function CareerGap() {
  const [resumes, setResumes] = useState([]);
  const [history, setHistory] = useState([]);
  const [resumeId, setResumeId] = useState('');
  const [jobDescription, setJobDescription] = useState('');
  const [roadmap, setRoadmap] = useState(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function loadHistory() {
    const data = await api('/career/roadmaps');
    setHistory(data.roadmaps);
    return data.roadmaps;
  }

  useEffect(() => {
    Promise.all([api('/resumes'), loadHistory()]).then(([resumeData, roadmaps]) => {
      setResumes(resumeData.resumes);
      if (resumeData.resumes[0]) setResumeId(resumeData.resumes[0].id);
      if (roadmaps[0]) setRoadmap(roadmaps[0]);
    }).catch(e => setError(e.message)).finally(() => setLoading(false));
  }, []);

  async function analyze(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const { roadmap: result } = await api('/career/gap', { method: 'POST', body: JSON.stringify({ resumeId, jobDescription }) });
      setRoadmap(result);
      await loadHistory();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function toggleTask(task, completed) {
    if (!roadmap) return;
    setError('');
    try {
      const { tasks } = await api(`/career/roadmaps/${roadmap.id}/tasks/${task.id}`, { method: 'PATCH', body: JSON.stringify({ completed }) });
      setRoadmap(value => ({ ...value, tasks }));
      setHistory(value => value.map(item => item.id === roadmap.id ? { ...item, tasks } : item));
    } catch (e) {
      setError(e.message);
    }
  }

  const taskProgress = useMemo(() => {
    const tasks = roadmap?.tasks || [];
    const completed = tasks.filter(task => task.completed).length;
    return { completed, total: tasks.length, percent: tasks.length ? Math.round((completed / tasks.length) * 100) : 0 };
  }, [roadmap]);

  if (loading) return <div className="career-loading"><LoaderCircle className="spin"/> Loading career data…</div>;

  return <div className="career-module-grid">
    {error && <div className="alert error career-alert" role="alert">{error}</div>}
    <form className="career-card career-input-card" onSubmit={analyze}>
      <div className="career-card-heading"><div className="career-icon violet"><Target size={19}/></div><div><h2>Find your next growth areas</h2><p>Compare a saved CV with a real job description to build a skill-specific learning plan.</p></div></div>
      <label className="career-field"><span>Choose your CV</span><select value={resumeId} onChange={e => setResumeId(e.target.value)} required><option value="" disabled>Select a saved CV</option>{resumes.map(resume => <option value={resume.id} key={resume.id}>{resume.title}</option>)}</select></label>
      {!resumes.length && <div className="career-inline-note">Save a CV before starting a career gap analysis.</div>}
      <label className="career-field"><span>Target job description</span><textarea rows="9" minLength="40" maxLength="20000" required value={jobDescription} onChange={e => setJobDescription(e.target.value)} placeholder="Paste the responsibilities, required skills and qualifications from the job posting."/></label>
      <div className="career-form-foot"><span>Recommendations are learning goals—not claims that you already have these skills.</span><button className="career-primary-button" disabled={busy || !resumes.length}>{busy ? <LoaderCircle className="spin" size={16}/> : <RefreshCw size={15}/>} Analyze gaps</button></div>
    </form>

    {history.length > 0 && <section className="career-card career-history-card">
      <div className="career-card-heading"><div className="career-icon"><BookOpenCheck size={18}/></div><div><h2>Saved roadmaps</h2><p>Continue a learning plan from your past analyses.</p></div></div>
      <div className="career-history-list">{history.map(item => <button key={item.id} className={`career-history-item ${roadmap?.id === item.id ? 'selected' : ''}`} onClick={() => setRoadmap(item)}><span><strong>{item.targetRole}</strong><small>{new Date(item.createdAt).toLocaleDateString()} · {item.missingSkills?.length || 0} identified gaps</small></span><ArrowRight size={15}/></button>)}</div>
    </section>}

    {roadmap && <section className="career-card career-results">
      <div className="career-card-heading career-result-heading"><div className="career-icon violet"><Target size={19}/></div><div><span className="career-overline">TARGET ROLE</span><h2>{roadmap.targetRole}</h2><p>Evidence-based job comparison · {new Date(roadmap.createdAt).toLocaleDateString()}</p></div></div>
      <div className="career-summary-grid">
        <div className="career-metric"><span className="career-progress-ring" style={{ '--progress': `${roadmap.analysis?.score || 0}%` }}><strong>{roadmap.analysis?.score ?? '—'}<small>{roadmap.analysis?.score === null || roadmap.analysis?.score === undefined ? '' : '%'}</small></strong></span><span>Compatibility estimate</span></div>
        <div className="career-metric"><strong>{roadmap.analysis?.skills?.matched?.length || 0}<small> skills</small></strong><span>Matched in your CV</span></div>
        <div className="career-metric"><strong>{roadmap.missingSkills?.length || 0}<small> skills</small></strong><span>Growth opportunities</span></div>
      </div>
      {roadmap.analysis?.skills?.matched?.length > 0 && <div className="career-skill-comparison"><h3>Skills found in your CV</h3><div className="career-chips">{roadmap.analysis.skills.matched.map(skill => <span className="career-chip matched" key={skill}><Check size={12}/>{skill}</span>)}</div></div>}
      {roadmap.missingSkills?.length > 0 ? <div className="career-skill-comparison"><h3>Skills to develop</h3><div className="career-chips">{roadmap.missingSkills.map(skill => <span className="career-chip missing" key={skill}><Circle size={11}/>{skill}</span>)}</div></div> : <div className="career-no-gaps"><Check size={16}/> No missing skills were detected in this comparison. Keep validating each requirement against your actual experience.</div>}
      <div className="career-roadmap-heading"><div><h3>Your learning roadmap</h3><p>Complete steps as you gain evidence. Progress is saved to your account.</p></div>{taskProgress.total > 0 && <div className="career-progress-label">{taskProgress.completed}/{taskProgress.total} complete</div>}</div>
      {taskProgress.total > 0 && <div className="career-progress-track" role="progressbar" aria-valuenow={taskProgress.percent} aria-valuemin="0" aria-valuemax="100"><span style={{ width: `${taskProgress.percent}%` }}/></div>}
      {roadmap.tasks?.length ? <div className="career-roadmap-list">{roadmap.tasks.map((task, index) => <article className={`career-roadmap-task ${task.completed ? 'completed' : ''}`} key={task.id}>
        <label className="career-task-check"><input type="checkbox" checked={Boolean(task.completed)} onChange={e => toggleTask(task, e.target.checked)}/><span><Check size={14}/></span></label>
        <div className="career-task-content"><div className="career-task-kicker">WEEK {task.week} · STEP {index + 1} · {task.skill}</div><h4>{task.title}</h4><p>{task.description}</p><div className="career-project-suggestion"><strong>Practice project</strong><span>{task.practiceProject}</span></div></div>
      </article>)}</div> : <div className="career-empty-small">No learning gaps were found, so no roadmap tasks are needed.</div>}
    </section>}
  </div>;
}
