// The server's news speak in ids (kings, decisions, works): put into words for the chronicle and the court's page.
import { t } from '../i18n/t';
import type { CourtView } from '../sim/court';

export function courtParams(v: CourtView | null | undefined, params: Record<string, unknown>): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  for (const [k, x] of Object.entries(params ?? {})) {
    const king = typeof x === 'string' ? v?.kings.find((y) => y.pid === x) : undefined;
    if (king) out[k] = t('court.king.short', { name: king.name, house: king.house });
    else if (k === 'kind' && typeof x === 'string') out[k] = t(`court.p.${x}.name`);
    else if (k === 'work' && typeof x === 'string') out[k] = t(`court.work.${x}`);
    else if (typeof x === 'string' || typeof x === 'number') out[k] = x;
  }
  return out;
}
