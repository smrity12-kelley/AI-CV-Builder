// Shared date and ordering rules for the resume preview and the PDF, so both always agree.

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const validMonth = value => /^\d{4}-(0[1-9]|1[0-2])$/.test(value || '');

export function currentMonth(now = new Date()) {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

// True when a YYYY-MM month is after the current month (real clock, not a fixed year).
export function isFutureMonth(value, now = new Date()) {
  return validMonth(value) && value > currentMonth(now);
}

// "2025-07" -> "Jul 2025". Anything else is shown as typed.
export function formatMonth(value) {
  if (!validMonth(value)) return String(value || '');
  const [year, month] = value.split('-');
  return `${MONTHS[Number(month) - 1]} ${year}`;
}

// Text for the end of a date range: ongoing items show "Present" (work) or "Pursuing" (education).
export function endLabel(item, kind = 'experience', now = new Date()) {
  const ongoing = kind === 'education' ? 'Pursuing' : 'Present';
  if (kind === 'experience' && item.current) return ongoing;
  if (isFutureMonth(item.endDate, now)) return ongoing;
  return formatMonth(item.endDate);
}

export function dateRange(item, kind = 'experience', now = new Date()) {
  return [formatMonth(item.startDate), endLabel(item, kind, now)].filter(Boolean).join(' – ');
}

// Higher number = higher qualification. Tokens are matched after removing dots, so "M.Tech" -> "mtech".
const LEVELS = [
  [6, /\b(phd|dphil|doctorate|doctor of)\b/],
  [5, /\b(master|masters|mtech|me|mca|mba|msc|mcom|ma|ms|mphil|march|mpharm|med|llm|md|pgdm|pgdba|pgdca|postgraduate|post graduate|pg)\b/],
  [4, /\b(bachelor|bachelors|btech|be|bca|bba|bsc|bcom|ba|bs|llb|mbbs|bds|barch|bpharm|bed|bdes|bfa|bms|graduation|undergraduate)\b/],
  [3, /\b(diploma|polytechnic|iti)\b/],
  [2, /\b(12th|xii|class 12|hsc|higher secondary|senior secondary|intermediate|puc|plus two)\b/],
  [1, /\b(10th|x|class 10|ssc|matriculation|matric|secondary|high school|sslc)\b/]
];

export function degreeLevel(degree) {
  const text = String(degree || '').toLowerCase().replace(/\./g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  if (!text) return 0;
  for (const [level, pattern] of LEVELS) if (pattern.test(text)) return level;
  return 0;
}

// An empty end date sorts as ongoing (newest).
const endKey = item => validMonth(item.endDate) ? item.endDate : '9999-12';
const startKey = item => validMonth(item.startDate) ? item.startDate : '0000-00';

// Highest degree first, then the latest end date, then the latest start date.
export function sortEducation(items = []) {
  return [...items].sort((a, b) =>
    degreeLevel(b.degree) - degreeLevel(a.degree)
    || endKey(b).localeCompare(endKey(a))
    || startKey(b).localeCompare(startKey(a)));
}
