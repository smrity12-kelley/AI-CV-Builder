import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import BrandLockup from './BrandLockup';
import './AuthFlow.css';

export default function TermsPage() {
  return <main className="terms-page">
    <Link to="/register"><ArrowLeft size={15}/> Back to registration</Link>
    <div style={{ marginBottom: 20 }}>
      <BrandLockup variant="stacked" to="/register" tagline="Apply smarter. Get shortlisted faster." />
    </div>
    <span className="studio-eyebrow"><span className="ej-brand-text">easyjob</span> · ACCOUNT TERMS</span>
    <h1>Terms and Conditions</h1>
    <p>By creating an account, you agree to use easyjob lawfully and provide accurate information in your CVs, applications, and other projects.</p>
    <h2>Your content and account</h2>
    <p>You are responsible for the content you create and for keeping your sign-in details secure. Your private CVs and projects are associated with your account and are not shared publicly unless a feature explicitly asks you to publish or submit them.</p>
    <h2>AI-generated content</h2>
    <p>AI suggestions may be incomplete or inaccurate. Review and verify generated text before using it. easyjob does not guarantee employment, interview selection, or any specific hiring outcome.</p>
    <h2>Fair use</h2>
    <p>Do not use the service to upload or share content you do not have permission to use, or to impersonate another person. Do not attempt to access another user's account or projects.</p>
    <footer className="terms-legal-footer">Easyjob Technologies Private Limited</footer>
  </main>;
}
