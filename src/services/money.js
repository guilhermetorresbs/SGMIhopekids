const MAX_CENTS = 9_000_000_000_000_000n;

export function parseCents(value, { allowZero = false } = {}) {
  if (typeof value !== 'string' && typeof value !== 'number') throw new TypeError('Valor inválido.');
  const text = String(value).trim().replace(',', '.');
  if (!/^(?:0|[1-9]\d{0,12})(?:\.\d{1,2})?$/.test(text)) throw new TypeError('Informe um valor com até duas casas decimais.');
  const [whole, fraction = ''] = text.split('.');
  const cents = BigInt(whole) * 100n + BigInt((fraction + '00').slice(0, 2));
  if ((!allowZero && cents <= 0n) || (allowZero && cents < 0n) || cents > MAX_CENTS) throw new RangeError('O valor está fora do limite permitido.');
  return cents.toString();
}

export function formatCents(value) {
  const cents = BigInt(String(value ?? 0));
  const negative = cents < 0n;
  const absolute = negative ? -cents : cents;
  const formatted = `${absolute / 100n},${String(absolute % 100n).padStart(2, '0')}`;
  return `${negative ? '-' : ''}R$ ${formatted.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;
}

export function centsInput(value) {
  const cents = BigInt(String(value ?? 0));
  return `${cents / 100n}.${String(cents % 100n).padStart(2, '0')}`;
}
