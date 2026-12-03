import type { Repo } from '../../store';
import { pushRecent } from './logic';

export const RECENTS_KEY = 'recents';

/** Notes a notebook as just opened (most recent first, at most 5). */
export async function recordRecent(repo: Repo, id: string): Promise<void> {
  const list = (await repo.meta<string[]>(RECENTS_KEY)) ?? [];
  await repo.setMeta(RECENTS_KEY, pushRecent(list, id));
}
