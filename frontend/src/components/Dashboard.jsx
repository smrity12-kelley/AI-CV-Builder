import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Copy, FileText, LoaderCircle, Plus, Sparkles, Trash2 } from 'lucide-react';
import { api } from '../api';
import { blankCV, templates } from '../data';
import Shell from './Shell';
import { validateFileName } from '../fileName';

export default function Dashboard({ user, onLogout }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const nav = useNavigate();

  async function load() {
    try {
      const d = await api('/resumes');
      setItems(d.resumes);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  async function create() {
    try {
      const d = await api('/resumes', {
        method: 'POST',
        body: JSON.stringify({ title: 'Untitled CV', template: 'modern', accentColor: '#2563eb', content: blankCV })
      });
      nav(`/editor/${d.resume.id}`);
    } catch (e) {
      setError(e.message);
    }
  }

  async function remove(id) {
    if (!confirm('Delete this CV? This cannot be undone.')) return;
    try {
      await api(`/resumes/${id}`, { method: 'DELETE' });
      setItems(v => v.filter(x => x.id !== id));
    } catch (e) {
      setError(e.message);
    }
  }

  async function duplicate(item) {
    setError('');
    try {
      const d = await api(`/resumes/${item.id}/duplicate`, { method: 'POST' });
      setItems(v => [d.resume, ...v]);
    } catch (e) {
      setError(e.message);
    }
  }

  async function rename(item) {
    const input = prompt('Choose a file name for this CV:', item.title);
    if (input === null) return;
    const title = input.trim().replace(/\.pdf$/i, '');
    const problem = validateFileName(title);
    if (problem) return setError(problem);
    setError('');
    try {
      const d = await api(`/resumes/${item.id}`, { method: 'PATCH', body: JSON.stringify({ title }) });
      setItems(v => v.map(x => x.id === item.id ? { ...x, ...d.resume } : x));
    } catch (e) {
      setError(e.message);
    }
  }

  return <Shell user={user} onLogout={onLogout}>
    <div className="topbar">
      <div>
        <div className="eyebrow">YOUR WORKSPACE</div>
        <h1>Good to see you, {user.name?.split(' ')[0]}.</h1>
        <p className="muted">Your next opportunity deserves a great first impression.</p>
      </div>
      <button className="primary-btn" onClick={create}><Plus size={18}/>Create new CV</button>
    </div>
    {error && <div className="alert error" role="alert">{error}</div>}
    <div className="section-heading">
      <div><h2>Your resumes</h2><p className="muted">Create, edit and keep your professional story up to date.</p></div>
      <span className="count-pill">{items.length} {items.length === 1 ? 'document' : 'documents'}</span>
    </div>
    {loading
      ? <div className="loading"><LoaderCircle className="spin"/> Loading your workspace…</div>
      : items.length === 0
        ? <div className="empty-state">
            <div className="empty-icon"><FileText size={28}/></div>
            <h3>Your next chapter starts with one page.</h3>
            <p>Create your first CV. You can edit every section, choose a design and export it as a PDF.</p>
            <button className="primary-btn" onClick={create}><Plus size={18}/>Create your first CV</button>
          </div>
        : <div className="resume-grid">
            {items.map(item => <div className="resume-card" key={item.id}>
              <div className="card-preview">
                <div className="fake-page">
                  <div className="fake-title"/><div className="fake-line short"/><div className="fake-rule"/>
                  <div className="fake-line"/><div className="fake-line"/><div className="fake-line half"/>
                  <div className="fake-rule"/><div className="fake-line"/><div className="fake-line short"/>
                </div>
                <span className="template-chip">{templates.find(t => t.id === item.template)?.name || item.template}</span>
              </div>
              <div className="resume-card-body">
                <div><h3 title={`${item.title}.pdf`}>{item.title}</h3><p>Edited {new Date(item.updatedAt).toLocaleDateString()}</p></div>
                <div className="card-actions">
                  <button className="icon-btn" title="Duplicate CV" aria-label={`Duplicate ${item.title}`} onClick={() => duplicate(item)}><Copy size={15}/></button>
                  <button className="icon-btn" title="Rename CV" aria-label={`Rename ${item.title}`} onClick={() => rename(item)}><FileText size={15}/></button>
                  <button className="icon-btn" title="Delete CV" aria-label={`Delete ${item.title}`} onClick={() => remove(item.id)}><Trash2 size={16}/></button>
                  <button className="text-btn" onClick={() => nav(`/editor/${item.id}`)}>Edit CV <ArrowRight size={15}/></button>
                </div>
              </div>
            </div>)}
          </div>}
    <div className="dashboard-tip">
      <Sparkles size={18}/>
      <span><strong>A little reminder:</strong> AI suggestions are here to improve your words, not invent your achievements. Keep every detail truthful.</span>
    </div>
  </Shell>;
}
