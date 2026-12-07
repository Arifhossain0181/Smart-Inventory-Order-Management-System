// Data access layer for System Activity Log entries

export class ActivityRepository {
  constructor(appState) {
    this.appState = appState;
  }

  findAll() {
    return this.appState.getSnapshot().activities;
  }

  addIn(draft, entry) {
    draft.activities.unshift(entry);
    return entry;
  }
}
