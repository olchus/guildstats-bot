// GS-03: ostatni PNG w pamięci, osobno dla tabeli dziennej i miesięcznej.
// Ważny tylko dla tego samego snapshotu (fetchedAt).
const slots = new Map(); // mode -> { pngBuffer, fetchedAt, createdAt }

function set(pngBuffer, { fetchedAt, mode, createdAt = new Date() }) {
  slots.set(mode, { pngBuffer, fetchedAt, createdAt });
}

function find({ fetchedAt, mode }) {
  const slot = slots.get(mode);
  if (!slot || slot.fetchedAt !== fetchedAt) return null;
  return { pngBuffer: slot.pngBuffer, createdAt: slot.createdAt };
}

function ageText(mode, now = new Date()) {
  const slot = slots.get(mode);
  if (!slot) return "";
  const s = Math.floor((now.getTime() - slot.createdAt.getTime()) / 1000);
  if (s < 60) return `${s}s`;
  return `${Math.floor(s / 60)}m`;
}

function clear() {
  slots.clear();
}

module.exports = { set, find, ageText, clear };
