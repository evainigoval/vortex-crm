import test from "node:test";
import assert from "node:assert/strict";
import {
  currentConsent,
  buildAudiences,
  deduplicateScans,
  isCompletedPurchase,
  isControlGroup,
  isMarketable,
  normalizeDate,
  normalizeEmail,
  normalizeName,
  normalizePhone,
  resolveCanonicalId,
  resolveRows,
  segmentCsv,
  sponsorshipTotal,
} from "./domain.mjs";

test("email normalization trims and lowercases without rewriting aliases", () => {
  assert.equal(normalizeEmail(" Runner001@Example.Test "), "runner001@example.test");
  assert.equal(normalizeEmail("e.v.a+demo@example.com"), "e.v.a+demo@example.com");
  assert.equal(normalizeEmail("not-an-email"), null);
});

test("Spanish phones normalize separators and reject unusable values", () => {
  assert.equal(normalizePhone("600 123 456"), "+34600123456");
  assert.equal(normalizePhone("+34 (600) 123-456"), "+34600123456");
  assert.equal(normalizePhone("abc"), null);
});

test("names compare without accents and repeated whitespace", () => {
  assert.equal(normalizeName("  MARÍA   LÓPEZ "), "maria lopez");
  assert.equal(normalizeName("  "), null);
});

test("mixed dates parse explicitly and invalid dates return null", () => {
  assert.equal(normalizeDate("31/12/2026"), "2026-12-31");
  assert.equal(normalizeDate("2026-02-28"), "2026-02-28");
  assert.equal(normalizeDate("31/02/2026"), null);
  assert.equal(normalizeDate("12-31-2026"), null);
});

test("identity resolver follows the course five passes and queues pass four", () => {
  const existing = [
    { contact_id: 1, email: "same@example.test", phone: "+34600123456", first_name: "Ana", last_name: "Lopez", city: "Madrid" },
    { contact_id: 2, email: "other@example.test", phone: "+34600123457", first_name: "Luis", last_name: "Diaz", city: "Getafe" },
  ];
  const rows = [
    { registration_id: 11, raw_email: " SAME@example.test ", raw_phone: null, raw_name: "Ana Lopez", raw_city: "Madrid" },
    { registration_id: 12, raw_email: null, raw_phone: "600 123 457", raw_name: "Luis Diaz", raw_city: "Getafe" },
    { registration_id: 13, raw_email: "new@example.test", raw_phone: "+34 600 123 456", raw_name: "Ana Lopez", raw_city: "Madrid" },
    { registration_id: 14, raw_email: null, raw_phone: null, raw_name: "Ana Lopez", raw_city: "Madrid" },
    { registration_id: 15, raw_email: "fresh@example.test", raw_phone: null, raw_name: "Nora Ruiz", raw_city: "Madrid" },
  ];
  const result = resolveRows(rows, existing);
  assert.deepEqual(result.links.map((link) => link.match_method), [
    "pass_1_email_exact", "pass_2_phone_exact_no_email", "pass_3_same_phone_different_emails", "pass_5_new_contact",
  ]);
  assert.equal(result.links[2].review_flag, true);
  assert.equal(result.review.length, 1);
  assert.equal(result.review[0].source_row_id, "14");
  assert.equal(result.passCounts.pass_4_review, 1);
});

test("re-running resolved inputs does not create another contact or link", () => {
  const rows = [{ registration_id: 1, raw_email: "one@example.test", raw_name: "One Runner", raw_city: "Madrid" }];
  const first = resolveRows(rows);
  const second = resolveRows(rows, first.contacts, first.links);
  assert.equal(second.links.length, 0);
  assert.equal(second.contacts.length, first.contacts.length);
  const reviewRow = { registration_id: 14, raw_email: null, raw_phone: null, raw_name: "Ana Lopez", raw_city: "Madrid" };
  const firstReview = resolveRows([reviewRow], [{ contact_id: 5, first_name: "Ana", last_name: "Lopez", city: "Madrid" }]);
  const rerunReview = resolveRows([reviewRow], firstReview.contacts, [], firstReview.review);
  assert.equal(rerunReview.review.length, 0);
});

test("QR scans need a credential binding, reject revoked tokens, and dedupe attendance", () => {
  const scans = [
    { scan_id: 1, qr_token: "valid", event_id: 9, scanned_at: "2026-10-01T09:00:00Z" },
    { scan_id: 2, qr_token: "valid", event_id: 9, scanned_at: "2026-10-01T09:01:00Z" },
    { scan_id: 3, qr_token: "revoked", event_id: 9, scanned_at: "2026-10-01T09:02:00Z", revoked: true },
    { scan_id: 4, qr_token: "unknown", event_id: 9, scanned_at: "2026-10-01T09:03:00Z" },
  ];
  assert.deepEqual(deduplicateScans(scans, new Map([["valid", 42], ["revoked", 43]])), [
    { scan_id: 1, contact_id: 42, event_id: 9, confirmed_at: "2026-10-01T09:00:00Z" },
  ]);
  assert.equal(Object.hasOwn(scans[0], "email"), false);
});

test("merge aliases resolve to survivor and detect cycles", () => {
  assert.equal(resolveCanonicalId(2, [{ contact_id: 1 }, { contact_id: 2, merged_into: 1 }]), 1);
  assert.throws(() => resolveCanonicalId(2, [{ contact_id: 2, merged_into: 3 }, { contact_id: 3, merged_into: 2 }]), /cycle/);
});

test("latest purpose-specific consent withdrawal suppresses email marketing", () => {
  const history = [
    { contact_id: 1, channel: "email", purpose: "marketing_email", status: "granted", recorded_at: "2026-01-01" },
    { contact_id: 1, channel: "email", purpose: "marketing_email", status: "withdrawn", recorded_at: "2026-01-02" },
  ];
  const consent = currentConsent(history);
  assert.equal(isMarketable({ contact_id: 1, email: "one@example.test" }, consent), false);
  assert.equal(isMarketable({ contact_id: 1, email: "one@example.test" }, currentConsent(history.slice(0, 1))), true);
});

test("live segments enforce consent, activity windows and completed-purchase exclusions", () => {
  const now = new Date("2026-12-13T00:00:00Z");
  const contacts = [
    { contact_id: 1, email: "runner1@example.test" },
    { contact_id: 2, email: "runner2@example.test" },
    { contact_id: 3, email: "runner3@example.test" },
  ];
  const consentHistory = [
    { contact_id: 1, channel: "email", purpose: "marketing_email", status: "granted", recorded_at: "2026-12-01" },
    { contact_id: 2, channel: "email", purpose: "marketing_email", status: "withdrawn", recorded_at: "2026-12-01" },
    { contact_id: 3, channel: "email", purpose: "marketing_email", status: "granted", recorded_at: "2026-12-01" },
  ];
  const attendances = [1, 2, 3].map((event_id, index) => ({ contact_id: 1, event_id, event_type: "free_run", confirmed_at: `2026-11-${String(20 + index).padStart(2, "0")}T10:00:00Z` }))
    .concat([{ contact_id: 3, event_id: 4, event_type: "free_run", confirmed_at: "2026-10-01T10:00:00Z" }]);
  const orders = [{ contact_id: 1, payment_status: "completed", purchased_at: "2026-12-05T00:00:00Z" }];
  const segments = buildAudiences({ contacts, attendances, orders, consentHistory, now });
  assert.deepEqual(segments.freeToPaid.map((row) => row.contact_id), []);
  assert.deepEqual(segments.winback.map((row) => row.contact_id), [3]);
});

test("segment CSV exports exactly one data row per audience member", () => {
  const audience = [
    { contact_id: 7, email: 'runner"7@example.test', first_name: "A", last_name: "Runner" },
    { contact_id: 8, email: "runner8@example.test", first_name: "B", last_name: "Runner" },
  ];
  const exported = segmentCsv(audience).split("\r\n");
  assert.equal(exported.length - 1, audience.length);
  assert.match(exported[1], /runner""7@example\.test/);
});

test("free-to-paid control assignment is deterministic at 10 percent", () => {
  assert.equal(isControlGroup(10), true);
  assert.equal(isControlGroup(20), true);
  assert.equal(isControlGroup(11), false);
});

test("refunds do not count as purchases and sponsorship sums exclude proposed or cancelled", () => {
  assert.equal(isCompletedPurchase({ payment_status: "refunded" }), false);
  assert.equal(isCompletedPurchase({ payment_status: "completed" }), true);
  assert.equal(sponsorshipTotal([
    { sponsorship_id: 1, status: "confirmed", sponsorship_value_eur: 100 },
    { sponsorship_id: 1, status: "confirmed", sponsorship_value_eur: 100 },
    { status: "completed", sponsorship_value_eur: 50 },
    { status: "proposed", sponsorship_value_eur: 999 },
    { status: "cancelled", sponsorship_value_eur: 888 },
  ]), 150);
});
