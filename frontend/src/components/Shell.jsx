import React from 'react';
import { NavLink } from 'react-router-dom';
import { Briefcase, FileText, LayoutDashboard, LogOut, Palette, Target, WandSparkles } from 'lucide-react';
import BrandLockup from './BrandLockup';

export default function Shell({ children, user, onLogout }) {
  return <div className="app-shell">
    <aside className="sidebar">
      <div>
        <BrandLockup variant="compact" to="/" />
        <span className="brand-subtitle">AI Resume Builder</span>
      </div>
      <div className="side-label">CREATE</div>
      <NavLink className="side-link" to="/" end><LayoutDashboard size={18}/>Studio home</NavLink>
      <NavLink className="side-link" to="/templates"><Palette size={18}/>Templates</NavLink>
      <div className="side-label">WORKSPACE</div>
      <NavLink className="side-link" to="/resumes"><FileText size={18}/>My resumes</NavLink>
      <NavLink className="side-link" to="/ats"><Target size={18}/>Find your fit (ATS)</NavLink>
      <NavLink className="side-link" to="/ai-writer"><WandSparkles size={18}/>AI Writing Studio</NavLink>
      <NavLink className="side-link" to="/career"><Briefcase size={18}/>Career Lab</NavLink>
      <div className="side-bottom">
        <div className="user-chip">
          <div className="avatar">{user?.name?.[0]?.toUpperCase() || 'U'}</div>
          <div><strong>{user?.name || 'Your account'}</strong><small>{user?.email}</small></div>
        </div>
        <button className="side-link side-button" onClick={onLogout}><LogOut size={17}/>Sign out</button>
        <div className="side-legal">easyjob Technologies Private Limited</div>
      </div>
    </aside>
    <main className="main-area">{children}</main>
  </div>;
}
