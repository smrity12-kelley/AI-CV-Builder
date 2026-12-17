import React, { useRef, useState } from 'react';
import { ArrowRight, Eye, EyeOff, LockKeyhole, Sparkles } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { api, setSession } from '../api';
import BrandLockup from './BrandLockup';
import './AuthFlow.css';

function validateField(field, value, form) {
  if (field === 'name' && value.trim().length < 2) return 'Enter your full name.';
  if (field === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())) return 'Enter a valid email address.';
  if (field === 'password') {
    if (value.length < 8) return 'Use at least 8 characters.';
    if (!/[a-z]/.test(value) || !/[A-Z]/.test(value) || !/[0-9]/.test(value)) return 'Include uppercase, lowercase and a number.';
  }
  if (field === 'confirmPassword' && value !== form.password) return 'Passwords do not match.';
  if (field === 'termsAccepted' && !value) return 'Accept the Terms and Conditions to create an account.';
  return '';
}

export default function AuthPage({ mode = 'login', onDone }) {
  const isRegister = mode === 'register';
  const [form, setForm] = useState({ name: '', email: '', password: '', confirmPassword: '', termsAccepted: false });
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const submitLock = useRef(false);
  const navigate = useNavigate();

  function update(field, value) {
    const next = { ...form, [field]: value };
    setForm(next);
    setErrors(previous => {
      const updated = { ...previous, [field]: validateField(field, value, next) };
      if (field === 'password' && previous.confirmPassword) updated.confirmPassword = validateField('confirmPassword', next.confirmPassword, next);
      return updated;
    });
  }

  function validateAll() {
    const fields = isRegister ? ['name', 'email', 'password', 'confirmPassword', 'termsAccepted'] : ['email', 'password'];
    const next = Object.fromEntries(fields.map(field => [field, validateField(field, form[field], form)]));
    setErrors(next);
    return Object.values(next).every(value => !value);
  }

  async function submit(event) {
    event.preventDefault();
    setMessage('');
    if (submitLock.current || !validateAll()) return;
    submitLock.current = true;
    setBusy(true);
    try {
      const payload = isRegister
        ? { name: form.name, email: form.email.trim().toLowerCase(), password: form.password, termsAccepted: form.termsAccepted }
        : { email: form.email.trim().toLowerCase(), password: form.password };
      const data = await api(`/auth/${mode}`, { method: 'POST', body: JSON.stringify(payload) });
      setSession(data.token, data.user);
      onDone(data.user);
      navigate('/');
    } catch (error) {
      setMessage(error.message);
    } finally {
      submitLock.current = false;
      setBusy(false);
    }
  }

  const strength = [form.password.length >= 8, /[a-z]/.test(form.password) && /[A-Z]/.test(form.password), /[0-9]/.test(form.password)].filter(Boolean).length;
  return <main className="auth-flow-page">
    <section className="auth-flow-visual">
      <div className="auth-flow-brand-wrap">
        <BrandLockup variant="stacked" to="/" dark tagline="Apply smarter. Get shortlisted faster." />
      </div>
      <div className="auth-flow-message"><div className="studio-eyebrow auth-flow-brand-eyebrow"><Sparkles size={14}/> easyjob AI Resume Builder</div><h1>Build resumes<br/>ready for shortlisting.</h1><p>ATS-ready templates, evidence-based AI writing support, and role-fit analysis in one easyjob workspace.</p><div className="auth-flow-note"><LockKeyhole size={17}/><span><strong>Your work stays yours.</strong><small>Private CVs and drafts are protected by your account.</small></span></div></div>
      <small className="auth-flow-footer">easyjob Technologies Private Limited · Apply smarter. Get shortlisted faster.</small>
    </section>
    <section className="auth-flow-form-wrap"><form className="auth-flow-form" onSubmit={submit} noValidate>
      <div className="studio-eyebrow">{isRegister ? 'GET STARTED' : 'WELCOME BACK'}</div><h2>{isRegister ? 'Create your easyjob account' : 'Sign in to easyjob'}</h2><p>{isRegister ? 'Your AI Resume Builder workspace is ready when you are.' : 'Continue working on your resumes and applications.'}</p>
      {message && <div className="alert error" role="alert">{message}</div>}
      {isRegister && <label className="auth-flow-field"><span>Full name</span><input autoComplete="name" value={form.name} onChange={event => update('name', event.target.value)} onBlur={event => setErrors(previous => ({ ...previous, name: validateField('name', event.target.value, form) }))} aria-invalid={Boolean(errors.name)} placeholder="Your full name"/>{errors.name && <small>{errors.name}</small>}</label>}
      <label className="auth-flow-field"><span>Email address</span><input type="email" autoComplete="email" value={form.email} onChange={event => update('email', event.target.value)} onBlur={event => setErrors(previous => ({ ...previous, email: validateField('email', event.target.value, form) }))} aria-invalid={Boolean(errors.email)} placeholder="you@example.com"/>{errors.email && <small>{errors.email}</small>}</label>
      <label className="auth-flow-field"><span>Password</span><div className="auth-password-wrap"><input type={showPassword ? 'text' : 'password'} autoComplete={isRegister ? 'new-password' : 'current-password'} value={form.password} onChange={event => update('password', event.target.value)} onBlur={event => setErrors(previous => ({ ...previous, password: validateField('password', event.target.value, form) }))} aria-invalid={Boolean(errors.password)} placeholder={isRegister ? 'At least 8 characters' : 'Your password'}/><button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword(value => !value)}>{showPassword ? <EyeOff size={16}/> : <Eye size={16}/>}</button></div>{isRegister && <div className="auth-password-strength"><span className={`strength-${strength}`}/><small>{strength === 3 ? 'Good password strength' : 'Use 8+ characters, upper/lowercase and a number'}</small></div>}{errors.password && <small>{errors.password}</small>}</label>
      {isRegister && <><label className="auth-flow-field"><span>Confirm password</span><input type={showPassword ? 'text' : 'password'} autoComplete="new-password" value={form.confirmPassword} onChange={event => update('confirmPassword', event.target.value)} onBlur={event => setErrors(previous => ({ ...previous, confirmPassword: validateField('confirmPassword', event.target.value, form) }))} aria-invalid={Boolean(errors.confirmPassword)} placeholder="Enter your password again"/>{errors.confirmPassword && <small>{errors.confirmPassword}</small>}</label>
        <label className="auth-terms"><input type="checkbox" checked={form.termsAccepted} onChange={event => update('termsAccepted', event.target.checked)}/><span>I accept the <Link to="/terms" target="_blank">Terms and Conditions</Link>.</span></label>{errors.termsAccepted && <small className="auth-field-error">{errors.termsAccepted}</small>}</>}
      <button className="auth-flow-submit" type="submit" disabled={busy}>{busy ? <span className="auth-flow-spinner"/> : null}{isRegister ? 'Create account' : 'Sign in'}<ArrowRight size={16}/></button>
      <div className="auth-flow-switch">{isRegister ? <>Already have an account? <Link to="/login">Sign in</Link></> : <>New to easyjob? <Link to="/register">Create an account</Link></>}</div>
    </form></section>
  </main>;
}
