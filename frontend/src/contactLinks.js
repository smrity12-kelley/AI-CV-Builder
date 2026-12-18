// Turns contact details into safe links: email -> mailto:, phone -> tel:, URLs -> http(s) only.
export function safeLink(value, kind) {
  const text = String(value || '').trim();
  if (!text) return null;
  if (kind === 'email') return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text) ? `mailto:${text}` : null;
  if (kind === 'phone') {
    const phone = text.replace(/[^\d+]/g, '');
    return /\d/.test(phone) ? `tel:${phone}` : null;
  }
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(text) ? text : `https://${text}`);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
}

// Contact items in the order the resume header shows them.
export function contactItems(personal = {}) {
  return [
    ['email', personal.email],
    ['phone', personal.phone],
    ['text', personal.location],
    ['url', personal.linkedin],
    ['url', personal.github],
    ['url', personal.website]
  ].filter(([, value]) => String(value || '').trim()).map(([kind, value]) => ({
    text: String(value).trim(),
    href: kind === 'text' ? null : safeLink(value, kind)
  }));
}
