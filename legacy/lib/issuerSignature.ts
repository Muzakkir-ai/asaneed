export const QARI_ZAKA_SIGNATURE = 'qari-zaka-v1' as const;
export const QARI_ZAKA_SIGNATURE_BASE = 'https://raw.githubusercontent.com/Muzakkir-ai/fonts/eba3899bbd7ff8c377d5fbb8a14d1598e83816e5';
export type IssuerSignature = '' | typeof QARI_ZAKA_SIGNATURE;
export function readIssuerSignature(styles: string): IssuerSignature { try { const value = JSON.parse(styles || '{}'); return value?.signature === QARI_ZAKA_SIGNATURE ? QARI_ZAKA_SIGNATURE : ''; } catch { return ''; } }
export function setIssuerSignature(styles: string, signature: IssuerSignature): string { let value: Record<string, unknown> = {}; try { const parsed = JSON.parse(styles || '{}'); if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) value = parsed; } catch {} if (signature) value.signature = signature; else delete value.signature; return JSON.stringify(value); }
