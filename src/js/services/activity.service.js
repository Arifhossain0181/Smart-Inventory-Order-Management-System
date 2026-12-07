// Business logic for recording and querying the system Activity Log

import { ACTIVITY_CATEGORIES, ACTIVITY_TYPES } from '../config/constants.js';
import { nowIso } from '../utils/date.js';
import { toCsv } from '../utils/formatters.js';
import { generateId } from '../utils/id.js';

export class ActivityService {
  constructor(appState, activityRepo) {
    this.appState = appState;
    this.activityRepo = activityRepo;
  }

  // Helper used inside atomic store transactions
  recordIn(draft, { type, category, description, entityId = null, createdAt = nowIso() }) {
    return this.activityRepo.addIn(draft, {
      id: generateId('ACT'),
      type,
      category,
      description,
      entityId,
      createdAt,
    });
  }

  getActivities({ search = '', category = 'all', limit = 0 } = {}) {
    const query = search.trim().toLowerCase();
    const all = this.activityRepo.findAll();

    const filtered = all.filter((entry) => {
      if (category !== 'all' && entry.category !== category) return false;
      if (!query) return true;
      return (
        entry.description.toLowerCase().includes(query) ||
        entry.type.toLowerCase().includes(query) ||
        (entry.entityId && entry.entityId.toLowerCase().includes(query))
      );
    });

    const sorted = filtered.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

    return limit > 0 ? sorted.slice(0, limit) : sorted;
  }

  logExport(reportName, count) {
    return this.appState.update((draft) =>
      this.recordIn(draft, {
        type: ACTIVITY_TYPES.CSV_EXPORTED,
        category: ACTIVITY_CATEGORIES.SYSTEM,
        description: `Exported ${reportName} CSV (${count} rows).`,
      })
    );
  }

  logReset() {
    return this.appState.update((draft) =>
      this.recordIn(draft, {
        type: ACTIVITY_TYPES.SYSTEM_RESET,
        category: ACTIVITY_CATEGORIES.SYSTEM,
        description: 'Reset workspace back to demo seed data.',
      })
    );
  }

  exportCsv(activities) {
    return toCsv(
      ['Activity ID', 'Category', 'Type', 'Description', 'Entity ID', 'Timestamp'],
      activities.map((a) => [
        a.id,
        a.category,
        a.type,
        a.description,
        a.entityId || '',
        a.createdAt,
      ])
    );
  }
}
