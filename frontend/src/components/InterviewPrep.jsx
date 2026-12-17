import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, CircleHelp, LoaderCircle, MessageCircleQuestion, Play, Save, Sparkles } from 'lucide-react';
import { api } from '../api';

const typeLabels = { technical: 'Technical', hr: 'HR / behavioral', scenario: 'Scenario' };

export default function InterviewPrep() {
  const [resumes, setResumes] = useState([]);
  const [history, setHistory] = useState([]);
  const [resumeId, setResumeId] = useState('');
  const [jobDescription, setJobDescription] = useState('');
  const [session, setSession] = useState(null);
  const [answers, setAnswers] = useState({});
  const [feedback, setFeedback] = useState(null);
  const [showSamples, setShowSamples] = useState({});
  const [mockMode, setMockMode] = useState(false);
  const [mockIndex, setMockIndex] = useState(0);
  const [busy, setBusy] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  async function loadHistory() {
    const data = await api('/interviews');
    setHistory(data.sessions);
  }

  useEffect(() => {
    Promise.all([api('/resumes'), loadHistory()]).then(([resumeData]) => {
      setResumes(resumeData.resumes);
      if (resumeData.resumes[0]) setResumeId(resumeData.resumes[0].id);
    }).catch(e => setError(e.message)).finally(() => setLoading(false));
  }, []);

  async function generate(e) {
    e.preventDefault();
    setBusy('generate');
    setError('');
    setMessage('');
    try {
      const { session: created } = await api('/interviews', { method: 'POST', body: JSON.stringify({ resumeId, jobDescription, questionCount: 9 }) });
      setSession(created);
      setAnswers({});
      setFeedback(null);
      setShowSamples({});
      setMockMode(false);
      setMockIndex(0);
      await loadHistory();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  }

  async function openSession(id) {
    setBusy(`history-${id}`);
    setError('');
    setMessage('');
    try {
      const { session: loaded } = await api(`/interviews/${id}`);
      setSession(loaded);
      setAnswers(Object.fromEntries((loaded.answers || []).map(item => [item.questionId, item.answer])));
      setFeedback(loaded.feedback || null);
      setMockMode(false);
      setMockIndex(0);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  }

  async function saveAnswers(currentAnswers = answers) {
    if (!session) return;
    await api(`/interviews/${session.id}/answers`, {
      method: 'PUT',
      body: JSON.stringify({ answers: session.questions.map(question => ({ questionId: question.id, answer: currentAnswers[question.id] || '' })) })
    });
  }

  async function handleSaveAnswers() {
    setBusy('save');
    setError('');
    setMessage('');
    try {
      await saveAnswers();
      setMessage('Your responses were saved securely.');
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  }

  async function evaluate() {
    setBusy('evaluate');
    setError('');
    setMessage('');
    try {
      await saveAnswers();
      const { feedback: result } = await api(`/interviews/${session.id}/evaluate`, { method: 'POST', body: JSON.stringify({}) });
      setFeedback(result);
      setMockMode(false);
      setMessage('Interview evaluation saved.');
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  }

  const answeredCount = useMemo(() => session?.questions.filter(question => (answers[question.id] || '').trim()).length || 0, [session, answers]);
  const visibleQuestions = mockMode ? session?.questions.slice(mockIndex, mockIndex + 1) || [] : session?.questions || [];

  if (loading) return <div className="career-loading"><LoaderCircle className="spin"/> Loading interview practice…</div>;

  return <div className="career-module-grid">
    {error && <div className="alert error career-alert" role="alert">{error}</div>}
    {message && <div className="alert success career-alert" role="status">{message}</div>}
    <form className="career-card career-input-card" onSubmit={generate}>
      <div className="career-card-heading"><div className="career-icon violet"><MessageCircleQuestion size={19}/></div><div><h2>Prepare for a real conversation</h2><p>Create technical, HR and scenario questions grounded in your CV and a target role.</p></div></div>
      <label className="career-field"><span>Choose your CV</span><select value={resumeId} onChange={e => setResumeId(e.target.value)} required><option value="" disabled>Select a saved CV</option>{resumes.map(resume => <option value={resume.id} key={resume.id}>{resume.title}</option>)}</select></label>
      {!resumes.length && <div className="career-inline-note">Save a CV before generating interview questions.</div>}
      <label className="career-field"><span>Target job description</span><textarea rows="7" minLength="40" maxLength="20000" required value={jobDescription} onChange={e => setJobDescription(e.target.value)} placeholder="Paste the role description to shape relevant questions."/></label>
      <div className="career-form-foot"><span>Sample answers use only facts supported by your CV. Unsupported examples are left blank.</span><button className="career-primary-button" disabled={busy === 'generate' || !resumes.length}>{busy === 'generate' ? <LoaderCircle className="spin" size={16}/> : <Sparkles size={15}/>} Generate practice</button></div>
    </form>

    {history.length > 0 && <section className="career-card career-history-card">
      <div className="career-card-heading"><div className="career-icon"><CircleHelp size={18}/></div><div><h2>Interview sessions</h2><p>Resume a saved preparation session and its feedback.</p></div></div>
      <div className="career-history-list">{history.map(item => <button key={item.id} className={`career-history-item ${session?.id === item.id ? 'selected' : ''}`} onClick={() => openSession(item.id)} disabled={busy === `history-${item.id}`}><span><strong>{item.targetRole}</strong><small>{new Date(item.createdAt).toLocaleDateString()} · {item.feedback ? `Score ${item.feedback.overallScore}%` : 'Not evaluated'}</small></span>{busy === `history-${item.id}` ? <LoaderCircle className="spin" size={15}/> : <ArrowRight size={15}/>}</button>)}</div>
    </section>}

    {session && <section className="career-card career-interview-session">
      <div className="career-card-heading"><div className="career-icon violet"><MessageCircleQuestion size={19}/></div><div><span className="career-overline">INTERVIEW PRACTICE</span><h2>{session.targetRole}</h2><p>{answeredCount} of {session.questions.length} questions answered · responses are private</p></div></div>
      <div className="career-mock-toolbar">{mockMode ? <><div><span className="career-overline">MOCK INTERVIEW · QUESTION {mockIndex + 1} OF {session.questions.length}</span><div className="career-mock-progress"><span style={{ width: `${((mockIndex + 1) / session.questions.length) * 100}%` }}/></div></div><button type="button" className="career-secondary-button" onClick={() => setMockMode(false)}>View all questions</button></> : <><p>Practice one question at a time, or work through the full set below.</p><button type="button" className="career-secondary-button" onClick={() => { setMockIndex(0); setMockMode(true); }}><Play size={14}/> Start mock interview</button></>}</div>
      <div className="career-questions-list">
        {visibleQuestions.map((question, index) => {
          const questionIndex = mockMode ? mockIndex : index;
          const itemFeedback = feedback?.answers?.find(item => item.questionId === question.id);
          return <article className="career-interview-question" key={question.id}>
            <div className="career-question-label"><span>{typeLabels[question.type] || question.type}</span><small>Question {questionIndex + 1}</small></div>
            <h3>{question.question}</h3>
            <label className="career-field"><span>Your answer</span><textarea rows={mockMode ? 6 : 4} maxLength="4000" value={answers[question.id] || ''} onChange={e => setAnswers(value => ({ ...value, [question.id]: e.target.value }))} placeholder="Use a real example. Describe your role, the actions you took and what you learned."/></label>
            {question.sampleAnswer ? <><button type="button" className="career-text-button" onClick={() => setShowSamples(value => ({ ...value, [question.id]: !value[question.id] }))}>{showSamples[question.id] ? 'Hide' : 'View'} CV-grounded sample answer</button>{showSamples[question.id] && <div className="career-sample-answer"><strong>Example from your CV</strong><p>{question.sampleAnswer}</p></div>}</> : <div className="career-inline-note">No supported example was found in the CV for this question. Answer only if you have real relevant experience.</div>}
            {itemFeedback && <div className="career-answer-feedback"><div><strong>{itemFeedback.score}%</strong><span>Answer feedback</span></div><p>{itemFeedback.feedback}</p><small><strong>Try next:</strong> {itemFeedback.suggestedNextStep}</small></div>}
          </article>;
        })}
      </div>
      {mockMode && <div className="career-mock-nav"><button type="button" className="career-secondary-button" disabled={mockIndex === 0} onClick={() => setMockIndex(value => Math.max(0, value - 1))}><ArrowLeft size={14}/> Previous</button>{mockIndex < session.questions.length - 1 ? <button type="button" className="career-primary-button" onClick={() => setMockIndex(value => value + 1)}>Next question <ArrowRight size={14}/></button> : <button type="button" className="career-primary-button" onClick={() => setMockMode(false)}><Check size={14}/> Finish mock interview</button>}</div>}
      <div className="career-interview-actions"><button type="button" className="career-secondary-button" disabled={busy === 'save'} onClick={handleSaveAnswers}>{busy === 'save' ? <LoaderCircle className="spin" size={15}/> : <Save size={15}/>} Save responses</button><button type="button" className="career-primary-button" disabled={busy === 'evaluate' || !answeredCount} onClick={evaluate}>{busy === 'evaluate' ? <LoaderCircle className="spin" size={15}/> : <Sparkles size={15}/>} Evaluate my answers</button></div>
      {feedback && <section className="career-evaluation">
        <div className="career-evaluation-score"><span>MOCK INTERVIEW SCORE</span><strong>{feedback.overallScore}<small>/100</small></strong><p>{feedback.summary}</p></div>
        <div className="career-evaluation-columns"><div><h3>Strengths</h3>{feedback.strengths?.map((item, index) => <p className="career-feedback-item" key={index}><Check size={14}/>{item}</p>)}</div><div><h3>Areas to improve</h3>{feedback.improvements?.map((item, index) => <p className="career-feedback-item improvement" key={index}><ArrowRight size={14}/>{item}</p>)}</div></div>
      </section>}
    </section>}
  </div>;
}
