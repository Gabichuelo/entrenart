export type TemplateVariables = Record<string, string | number | null | undefined>;

/**
 * Reemplaza marcadores {{variable}} en plantillas de comunicación.
 * Los marcadores sin valor definido se sustituyen por cadena vacía.
 */
export function renderNotificationTemplate(template: string, vars: TemplateVariables): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, key: string) => {
    const value = vars[key];
    if (value === null || value === undefined) {
      return '';
    }
    return String(value);
  });
}

export function normalizePhoneForWhatsApp(phone: string | null | undefined): string {
  if (!phone) return '';
  const trimmed = phone.trim();
  if (!trimmed) return '';

  const hasInternationalPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return '';

  if (hasInternationalPlus) {
    return digits;
  }

  if (digits.startsWith('00') && digits.length > 4) {
    return digits.slice(2);
  }

  // Número móvil/fijo español de 9 dígitos sin prefijo internacional
  if (digits.length === 9 && /^[6789]/.test(digits)) {
    return `34${digits}`;
  }

  return digits;
}

export function buildWhatsAppUrl(phone: string | null | undefined, text: string): string {
  const normalizedPhone = normalizePhoneForWhatsApp(phone);
  const encodedText = encodeURIComponent(text);
  if (!normalizedPhone) {
    return `https://wa.me/?text=${encodedText}`;
  }
  return `https://wa.me/${normalizedPhone}?text=${encodedText}`;
}
