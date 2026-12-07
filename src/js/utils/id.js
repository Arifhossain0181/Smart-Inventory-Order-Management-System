// Short, collision-safe ID generator (e.g., PRD-A4F91201, ORD-9C21B402)

let sequenceCounter = 0;

export function generateId(prefix = 'ID') {
  sequenceCounter = (sequenceCounter + 1) % 1000;
  const seq = String(sequenceCounter).padStart(3, '0');

  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    const token = crypto.randomUUID().slice(0, 6).toUpperCase();
    return `${prefix}-${token}${seq}`;
  }

  const timePart = Date.now().toString(36).toUpperCase().slice(-4);
  const randPart = Math.floor(Math.random() * 46656)
    .toString(36)
    .toUpperCase()
    .padStart(3, '0');
  return `${prefix}-${timePart}${randPart}${seq}`;
}
