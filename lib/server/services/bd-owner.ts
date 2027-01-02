type OwnershipEvent = {
  kind: string;
  createdAt: string;
  ownerId?: string;
  previousOwnerId?: string;
};

// Receives one account's activity in insertion order. Reassignments must not
// transfer existing business to the next owner. Preserve explicit unassigned
// values, and never infer identities from the display names in old log text.
export function ownerAt(account: { ownerId: string }, events: OwnershipEvent[], at: string): string {
  const when = Date.parse(at);
  if (!Number.isFinite(when)) return "";
  let owner = account.ownerId;
  for (let i = events.length - 1; i >= 0; i--) {
    const event = events[i];
    if (event.kind !== "Owner") continue;
    if (Date.parse(event.createdAt) <= when) return event.ownerId ?? owner;
    owner = event.previousOwnerId ?? "";
  }
  return owner;
}
