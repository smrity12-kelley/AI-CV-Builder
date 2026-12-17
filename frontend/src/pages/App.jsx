import React, { useEffect, useState, Suspense, lazy } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { api, clearSession, getToken, setSession } from '../api';
import Shell from '../components/Shell';

const Dashboard = lazy(() => import('../components/Dashboard.jsx'));
const Editor = lazy(() => import('../components/Editor.jsx'));
const ATSAnalyzer = lazy(() => import('../components/ATSAnalyzer.jsx'));
const AIWritingAssistant = lazy(() => import('../components/AIWritingAssistant.jsx'));
const CareerSuite = lazy(() => import('../components/CareerSuite.jsx'));
const CreationDashboard = lazy(() => import('../components/CreationDashboard.jsx'));
const TemplateMarketplace = lazy(() => import('../components/TemplateMarketplace.jsx'));
const StudioEditor = lazy(() => import('../components/StudioEditor.jsx'));
const AuthPage = lazy(() => import('../components/AuthPage.jsx'));
const TermsPage = lazy(() => import('../components/TermsPage.jsx'));

export default function App() {
  const [user, setUser] = useState(() => {
    if (!getToken()) { clearSession(); return null; }
    try { return JSON.parse(localStorage.getItem('forma_user')); } catch { clearSession(); return null; }
  });

  function logout() {
    clearSession();
    setUser(null);
  }

  useEffect(() => {
    const onUnauthorized = () => setUser(null);
    window.addEventListener('forma:unauthorized', onUnauthorized);
    if (getToken()) {
      api('/auth/me').then(({ user: verified }) => {
        setSession(getToken(), verified);
        setUser(verified);
      }).catch(() => {});
    }
    return () => window.removeEventListener('forma:unauthorized', onUnauthorized);
  }, []);

  const lazyPage = content => (
    <Suspense fallback={<div role="status" aria-live="polite" style={{ padding: 24 }}>Loading page…</div>}>
      {content}
    </Suspense>
  );
  const protectedPage = content => (user ? <Shell user={user} onLogout={logout}>{lazyPage(content)}</Shell> : <Navigate to="/login"/>);

  return <Routes>
    <Route path="/terms" element={lazyPage(<TermsPage/>)}/>
    <Route path="/login" element={user ? <Navigate to="/"/> : lazyPage(<AuthPage mode="login" onDone={setUser}/>)}/>
    <Route path="/register" element={user ? <Navigate to="/"/> : lazyPage(<AuthPage mode="register" onDone={setUser}/>)}/>
    <Route path="/" element={protectedPage(<CreationDashboard user={user}/>)} />
    <Route path="/resumes" element={user ? lazyPage(<Dashboard user={user} onLogout={logout}/>) : <Navigate to="/login"/>} />
    <Route path="/templates" element={protectedPage(<TemplateMarketplace/>)} />
    <Route path="/templates/:category" element={protectedPage(<TemplateMarketplace/>)} />
    <Route path="/studio/:id" element={protectedPage(<StudioEditor/>)} />
    <Route path="/ats" element={protectedPage(<ATSAnalyzer/>)} />
    <Route path="/ai-writer" element={protectedPage(<AIWritingAssistant/>)} />
    <Route path="/career" element={protectedPage(<CareerSuite/>)} />
    <Route path="/editor/:id" element={user ? lazyPage(<Editor user={user} onLogout={logout}/>) : <Navigate to="/login"/>}/>
    <Route path="*" element={<Navigate to="/"/>}/>
  </Routes>;
}
