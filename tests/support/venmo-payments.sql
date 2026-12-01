-- Fictional extra rows for the end-to-end database, added after the app's own Addams seed (one statement per line).
-- Venmo payments for "Needs a note": two that need one (a posted, bank-confirmed one is locked), one that has a note
-- already, and one too old to be listed.
INSERT INTO "entries" ("id", "date", "amount_cents", "status", "source", "confirmed", "note", "owner", "created_at", "updated_at") VALUES ('pay-locked', '2026-11-28', -2000, 'posted', 'bank', 1, 'Venmo', 'household', '2026-12-03T15:00:00.000Z', '2026-12-03T15:00:00.000Z');
INSERT INTO "entries" ("id", "date", "amount_cents", "status", "source", "confirmed", "note", "owner", "created_at", "updated_at") VALUES ('pay-received', '2026-12-01', 6500, 'posted', 'bank', 0, 'Venmo payment', 'household', '2026-12-03T15:00:00.000Z', '2026-12-03T15:00:00.000Z');
INSERT INTO "entries" ("id", "date", "amount_cents", "status", "source", "confirmed", "note", "owner", "created_at", "updated_at") VALUES ('pay-noted', '2026-11-20', -1500, 'posted', 'bank', 0, 'Venmo - swim lessons', 'household', '2026-12-03T15:00:00.000Z', '2026-12-03T15:00:00.000Z');
INSERT INTO "entries" ("id", "date", "amount_cents", "status", "source", "confirmed", "note", "owner", "created_at", "updated_at") VALUES ('pay-old', '2026-10-02', -900, 'posted', 'bank', 0, 'Venmo', 'household', '2026-12-03T15:00:00.000Z', '2026-12-03T15:00:00.000Z');
