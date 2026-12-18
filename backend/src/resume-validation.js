import { getCountries, isValidPhoneNumber } from 'libphonenumber-js';

const countryCodes = new Set(getCountries());
const validMonth = value => /^\d{4}-(0[1-9]|1[0-2])$/.test(value || '');

function isValidWebUrl(value) {
  if (!value) return true;
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) && Boolean(url.hostname.includes('.')) && !url.username && !url.password;
  } catch {
    return false;
  }
}

export function validateResumeContent(content = {}) {
  const errors = [];
  const add = (path, message) => errors.push({ path, message });
  const data = content && typeof content === 'object' ? content : {};
  const personal = data.personal && typeof data.personal === 'object' ? data.personal : {};
  const items = value => Array.isArray(value) ? value : [];
  const object = value => value && typeof value === 'object' ? value : {};
  const required = [
    ['fullName', 'Enter your full name.'],
    ['headline', 'Enter your professional title.'],
    ['email', 'Enter your email address.'],
    ['phone', 'Enter your phone number.'],
    ['country', 'Select your country.'],
    ['city', 'Enter your city.'],
    ['linkedin', 'Enter your LinkedIn profile URL.']
  ];
  required.forEach(([key, message]) => {
    if (!String(personal[key] || '').trim()) add(`personal.${key}`, message);
  });
  if (personal.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(personal.email).trim())) add('personal.email', 'Enter a valid email address.');
  if (personal.country && !countryCodes.has(personal.country)) add('personal.country', 'Select a valid country.');
  if (personal.phone && personal.country && countryCodes.has(personal.country) && !isValidPhoneNumber(personal.phone, personal.country)) {
    add('personal.phone', 'Enter a valid phone number for the selected country.');
  }
  for (const key of ['linkedin', 'github', 'website']) {
    if (personal[key] && !isValidWebUrl(String(personal[key]).trim())) add(`personal.${key}`, 'Enter a complete http:// or https:// URL.');
  }
  if (!String(personal.github || '').trim() && !String(personal.website || '').trim()) {
    add('personal.links', 'Add at least one valid GitHub or portfolio URL.');
  }

  items(data.experience).forEach((rawItem, index) => {
    const item = object(rawItem);
    const prefix = `experience.${item.id || index}`;
    if (!String(item.role || '').trim()) add(`${prefix}.role`, 'Enter the job title for this experience.');
    if (!String(item.company || '').trim()) add(`${prefix}.company`, 'Enter the organization for this experience.');
    if (!validMonth(item.startDate)) add(`${prefix}.startDate`, 'Choose a valid start month.');
    if (!item.current && !validMonth(item.endDate)) add(`${prefix}.endDate`, 'Choose an end month or mark this as your current role.');
    if (validMonth(item.startDate) && !item.current && validMonth(item.endDate) && item.endDate < item.startDate) {
      add(`${prefix}.endDate`, 'The end date must be after the start date.');
    }
    if (!items(item.bullets).some(bullet => String(bullet).trim())) add(`${prefix}.bullets`, 'Add at least one responsibility or achievement.');
  });

  items(data.education).forEach((rawItem, index) => {
    const item = object(rawItem);
    const prefix = `education.${item.id || index}`;
    if (!String(item.degree || '').trim()) add(`${prefix}.degree`, 'Enter a degree or course.');
    if (!String(item.school || '').trim()) add(`${prefix}.school`, 'Enter the institution name.');
    if (!validMonth(item.startDate)) add(`${prefix}.startDate`, 'Choose a valid start month.');
    if (item.endDate && !validMonth(item.endDate)) add(`${prefix}.endDate`, 'Choose a valid end month.');
    if (validMonth(item.startDate) && validMonth(item.endDate) && item.endDate < item.startDate) add(`${prefix}.endDate`, 'The end date must be after the start date.');
  });

  items(data.projects).forEach((rawItem, index) => {
    const item = object(rawItem);
    const prefix = `projects.${item.id || index}`;
    if (!String(item.name || '').trim()) add(`${prefix}.name`, 'Enter a project name.');
    if (!String(item.description || '').trim()) add(`${prefix}.description`, 'Describe the project.');
    if (item.link && !isValidWebUrl(String(item.link).trim())) add(`${prefix}.link`, 'Enter a complete http:// or https:// URL.');
  });

  const skills = items(data.skills);
  if (skills.some(skill => !String(skill).trim())) add('skills', 'Remove empty skills or enter a skill name.');
  if (new Set(skills.map(skill => String(skill).trim().toLowerCase())).size !== skills.length) add('skills', 'Remove duplicate skills.');
  if (items(data.certifications).some(item => !String(item).trim())) add('certifications', 'Remove empty certification rows.');
  return errors;
}
