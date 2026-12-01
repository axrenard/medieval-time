import { describe, expect, it } from 'vitest';
import { JOB_GROUPS } from '../../src/ui/jobsPanel';
import { TRADES } from '../../src/sim/jobs';

describe('the trades, by group', () => {
  it('each trade sits in exactly one group', () => {
    const all = Object.values(JOB_GROUPS).flat();
    expect([...all].sort()).toEqual([...TRADES].sort());
  });
});
