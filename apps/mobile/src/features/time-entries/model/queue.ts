// The app's single local queue over the SQLite singleton.
import { getDatabase } from '@/services/database';
import { lazyRepository } from './lazy-repository';

export const timeEntries = lazyRepository(getDatabase);
