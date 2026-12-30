/**
 * Utilitários TypeScript de CPF (validação Mod-11, formatação e máscara)
 * e decodificação de número / QR Code de Comanda Individual.
 */

export function cleanCpf(raw = ''): string {
  return String(raw || '').replace(/\D/g, '').slice(0, 11);
}

export function formatCpf(raw = ''): string {
  const d = cleanCpf(raw);
  if (d.length <= 3) return d;
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`;
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9, 11)}`;
}

export function formatPhoneBR(raw = ''): string {
  const d = String(raw || '').replace(/\D/g, '').slice(0, 11);
  if (!d) return '';
  if (d.length <= 2) return `(${d}`;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

export function isValidCpf(raw = ''): boolean {
  const cpf = cleanCpf(raw);
  if (cpf.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(cpf)) return false;

  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += Number(cpf[i]) * (10 - i);
  }
  let rev = 11 - (sum % 11);
  if (rev === 10 || rev === 11) rev = 0;
  if (rev !== Number(cpf[9])) return false;

  sum = 0;
  for (let i = 0; i < 10; i++) {
    sum += Number(cpf[i]) * (11 - i);
  }
  rev = 11 - (sum % 11);
  if (rev === 10 || rev === 11) rev = 0;
  return rev === Number(cpf[10]);
}

export function parseComandaNumericCode(raw = ''): number | null {
  const text = String(raw || '').trim();
  if (!text) return null;

  const prefixMatch = text.match(/COMANDAPRO:COMANDA:(\d+)/i);
  if (prefixMatch) {
    const n = parseInt(prefixMatch[1], 10);
    return n > 0 ? n : null;
  }

  const urlMatch = text.match(/[?&]comanda=(\d+)/i);
  if (urlMatch) {
    const n = parseInt(urlMatch[1], 10);
    return n > 0 ? n : null;
  }

  const pureMatch = text.replace(/^#/, '').trim();
  if (/^\d{1,6}$/.test(pureMatch)) {
    const n = parseInt(pureMatch, 10);
    return n > 0 ? n : null;
  }

  return null;
}

export function buildComandaQrPayload(numero: number): string {
  return `COMANDAPRO:COMANDA:${Number(numero)}`;
}

export function formatComandaNumber(numero?: number | null): string {
  if (!numero && numero !== 0) return '—';
  return String(numero).padStart(3, '0');
}
