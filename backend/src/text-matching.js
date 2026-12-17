export const SKILL_TERMS = [
  'javascript', 'typescript', 'react', 'next.js', 'node.js', 'python', 'java', 'c++', 'c#', '.net',
  'sql', 'postgresql', 'mysql', 'mongodb', 'redis', 'html', 'css', 'rest api', 'graphql', 'aws',
  'azure', 'google cloud', 'docker', 'kubernetes', 'git', 'linux', 'machine learning', 'data analysis',
  'data visualization', 'excel', 'power bi', 'tableau', 'pandas', 'numpy', 'statistics', 'scikit-learn',
  'tensorflow', 'pytorch', 'cybersecurity', 'networking', 'salesforce', 'figma', 'project management',
  'agile', 'scrum', 'communication', 'leadership', 'financial modeling', 'accounting', 'marketing',
  'seo', 'customer service', 'product management', 'user research', 'testing', 'ci/cd'
];

const SKILL_ALIASES = {
  react: ['react.js', 'reactjs'],
  'next.js': ['nextjs'],
  'node.js': ['nodejs'],
  '.net': ['asp.net', 'dotnet'],
  postgresql: ['postgres'],
  'rest api': ['rest apis', 'restful api', 'restful apis']
};

export function normalizeText(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/\.+(?=$|[^a-z0-9+#.])/g, ' ')
    .replace(/[^a-z0-9+#.]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function containsTerm(text, term) {
  const normalizedTerm = normalizeText(term);
  if (!normalizedTerm) return false;
  const haystack = ` ${normalizeText(text)} `;
  if (haystack.includes(` ${normalizedTerm} `)) return true;

  const aliases = SKILL_ALIASES[normalizedTerm];
  if (aliases && aliases.some(alias => haystack.includes(` ${normalizeText(alias)} `))) {
    return true;
  }
  return normalizedTerm === '.net' && /(?:^|[^a-z0-9])asp\.net(?![a-z0-9])/i.test(String(text || ''));
}

const NUMBER_PATTERN = /\b\d+(?:[,.]\d+)?\+?(?:\s*(?:%|x(?![a-z0-9])|years?(?![a-z0-9])|yrs?(?![a-z0-9])|months?(?![a-z0-9])|weeks?(?![a-z0-9])|days?(?![a-z0-9])))?/gi;

export function hasUnsupportedNumbers(text, source) {
  const normalizeNum = value => String(value).toLowerCase().replace(/\s+/g, '');
  const values = String(text || '').match(NUMBER_PATTERN) || [];
  const sourceNumbers = new Set((String(source || '').match(NUMBER_PATTERN) || []).map(normalizeNum));
  return values.some(value => !sourceNumbers.has(normalizeNum(value)));
}
