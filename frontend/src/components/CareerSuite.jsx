import React, { useState } from 'react';
import { BookOpenCheck, MessageCircleQuestion } from 'lucide-react';
import CareerGap from './CareerGap';
import InterviewPrep from './InterviewPrep';
import './CareerSuite.css';

const tabs = [
  ['roadmap', BookOpenCheck, 'Career gaps'],
  ['interview', MessageCircleQuestion, 'Interview prep']
];

export default function CareerSuite() {
  const [active, setActive] = useState('roadmap');
  return <div className="career-suite">
    <header className="career-heading">
      <div className="career-overline"><span className="ej-brand-text">easyjob</span> · CAREER LAB</div>
      <h1>Plan your next career move.</h1>
      <p>Compare job-specific skill gaps and practice with a grounded interview coach.</p>
    </header>
    <nav className="career-tabs" aria-label="Career tools">
      {tabs.map(([id, Icon, label]) => <button key={id} className={active === id ? 'active' : ''} onClick={() => setActive(id)}><Icon size={17}/>{label}</button>)}
    </nav>
    <div className="career-module">
      {active === 'roadmap' && <CareerGap/>}
      {active === 'interview' && <InterviewPrep/>}
    </div>
  </div>;
}
