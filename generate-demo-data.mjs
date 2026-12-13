import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { resolveRows } from "./domain.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = resolve(root, "data");
await mkdir(dataDir, { recursive: true });

const pad = (value, length = 3) => String(value).padStart(length, "0");
const csv = (rows, columns) => [columns.join(","), ...rows.map((row) => columns.map((key) => {
  const value = row[key] == null ? "" : typeof row[key] === "object" ? JSON.stringify(row[key]) : String(row[key]);
  return /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}).join(","))].join("\n") + "\n";
const names = ["Lucia", "Mateo", "Sofia", "Hugo", "Paula", "Leo", "Claudia", "Daniel", "Valeria", "Pablo", "Ines", "Mario"];
const surnames = ["Martin", "Ruiz", "Torres", "Navarro", "Serrano", "Vega", "Castro", "Molina", "Iglesias", "Ortega", "Prieto", "Santos", "Gil", "Ramos", "Leon"];
const cities = ["Madrid", "Alcobendas", "Getafe", "Pozuelo de Alarcon"];
const locations = ["Parque del Retiro, Madrid", "Madrid Rio, Madrid", "Casa de Campo, Madrid", "Parque del Oeste, Madrid"];

const events = Array.from({ length: 40 }, (_, index) => {
  const n = index + 1;
  const week = Math.floor((n - 1) / 2);
  const dayOffset = n % 2 === 1 ? 0 : 2;
  const date = new Date(Date.UTC(2026, 8, 4 + week * 7 + dayOffset));
  const clock = n % 2 === 1 ? "19:00:00" : "09:00:00";
  const startsAt = `${date.toISOString().slice(0, 10)}T${clock}Z`;
  const published = new Date(Date.UTC(2026, 7, 28 + week * 7)).toISOString().slice(0, 10);
  return {
    event_id: n,
    name: `VORTEX Demo Event ${pad(n, 2)}`,
    event_type: n % 5 === 0 ? "paid_event" : "free_run",
    starts_at: startsAt,
    location: locations[index % locations.length],
    published_at: `${published}T12:00:00Z`,
  };
});

const registrations = Array.from({ length: 300 }, (_, index) => {
  const n = index + 1;
  const p = n % 37 === 0 ? 1 : ((n - 1) % 180) + 1;
  const personName = `${names[(p - 1) % names.length]} ${surnames[(p - 1) % surnames.length]} ${pad(p)}`;
  const noEmail = n % 37 === 0 || n % 17 === 0;
  const rawEmail = noEmail ? "" : n % 29 === 0 ? `alternate${pad((p % 80) + 1)}@example.test` : n % 31 === 0 ? ` Runner${pad(p)}@Example.Test ` : `runner${pad(p)}@example.test`;
  const rawPhone = n % 37 === 0 || n % 11 === 0 ? "" : `+34 000 000 ${pad((p % 180) + 1)}`;
  const event = events[index % events.length];
  const registeredAt = new Date(new Date(event.starts_at).getTime() - ((n % 14) + 1) * 86400000).toISOString();
  return {
    registration_id: n,
    event_id: event.event_id,
    raw_name: personName,
    raw_city: cities[(p - 1) % cities.length],
    raw_email: rawEmail,
    raw_phone: rawPhone,
    registered_at: registeredAt,
    opt_in_evidence: { source: "fictional website form", marketing_email_opt_in: n % 4 !== 0, synthetic: true },
  };
});

const scans = Array.from({ length: 500 }, (_, index) => {
  const n = index + 1;
  const event = events[(n - 1) % 40];
  const scanned = new Date(new Date(event.starts_at).getTime() + 5 * 60000 + (n % 110) * 60000).toISOString();
  return { scan_id: n, qr_token: `DEMO-QR-${pad(((n - 1) % 180) + 1, 4)}`, event_id: event.event_id, scanned_at: scanned };
});

const buyerNames = ["Lucía Martín", "Mateo Ruiz", "Sofía Torres", "Hugo Navarro", "Paula Serrano", "Leo Vega"];
const orders = Array.from({ length: 180 }, (_, index) => {
  const n = index + 1;
  const p = ((n - 1) % 180) + 1;
  const event = events[(((n - 1) % 8) + 1) * 5 - 1];
  const purchasedAt = new Date(new Date(event.starts_at).getTime() - ((n % 21) + 1) * 86400000).toISOString();
  const email = n % 19 === 0 ? "" : n % 23 === 0 ? ` Buyer${pad(p)}@Example.Test ` : `runner${pad(p)}@example.test`;
  const paymentStatus = n % 20 === 0 ? "refunded" : n % 13 === 0 ? "pending" : n % 17 === 0 ? "cancelled" : "completed";
  return { order_id: n, event_id: event.event_id, buyer_name: buyerNames[(p - 1) % buyerNames.length], buyer_email: email, amount_eur: [10, 15, 20, 25][n % 4].toFixed(2), payment_status: paymentStatus, purchased_at: purchasedAt };
});

const brands = Array.from({ length: 12 }, (_, index) => ({ brand_id: index + 1, name: `VORTEX Demo Brand ${pad(index + 1, 2)}` }));
const brandContacts = Array.from({ length: 18 }, (_, index) => ({
  brand_contact_ref: index + 1,
  brand_name: brands[index % 12].name,
  email: `brand.contact.${pad(index + 1, 2)}@example.test`,
  first_name: "Brand Contact",
  last_name: pad(index + 1, 2),
  role: index === 0 ? "Partnership lead" : "Brand representative",
}));
const sponsorships = Array.from({ length: 16 }, (_, index) => ({
  sponsorship_id: index + 1,
  brand_name: brands[index % 12].name,
  event_name: events[(((index % 8) + 1) * 5) - 1].name,
  sponsorship_value_eur: [250, 500, 750, 1000][(index + 1) % 4].toFixed(2),
  status: ["confirmed", "completed", "cancelled", "proposed"][index % 4],
}));
const b2bContacts = brandContacts.map((person, index) => ({
  contact_id: index + 1,
  email: person.email,
  first_name: person.first_name,
  last_name: person.last_name,
  city: "Madrid",
}));
const identitySimulation = resolveRows(registrations, b2bContacts);

const output = [
  ["events.csv", events, ["event_id", "name", "event_type", "starts_at", "location", "published_at"]],
  ["registrations.csv", registrations, ["registration_id", "event_id", "raw_name", "raw_city", "raw_email", "raw_phone", "registered_at", "opt_in_evidence"]],
  ["qr_scans.csv", scans, ["scan_id", "qr_token", "event_id", "scanned_at"]],
  ["ticket_orders.csv", orders, ["order_id", "event_id", "buyer_name", "buyer_email", "amount_eur", "payment_status", "purchased_at"]],
  ["brands.csv", brands, ["brand_id", "name"]],
  ["brand_contacts.csv", brandContacts, ["brand_contact_ref", "brand_name", "email", "first_name", "last_name", "role"]],
  ["sponsorships.csv", sponsorships, ["sponsorship_id", "brand_name", "event_name", "sponsorship_value_eur", "status"]],
];
for (const [filename, rows, columns] of output) await writeFile(resolve(dataDir, filename), csv(rows, columns), "utf8");

const count = (predicate) => registrations.filter(predicate).length;
const groundTruth = {
  dataset_version: "vortex-demo-v1",
  deterministic: true,
  synthetic_only: true,
  reserved_email_domain: "example.test",
  expected_row_counts: { events: events.length, registrations: registrations.length, qr_scans: scans.length, ticket_orders: orders.length, brands: brands.length, brand_contacts: brandContacts.length, sponsorships: sponsorships.length },
  injected_cases: {
    registrations_missing_email: count((row) => !row.raw_email),
    registrations_missing_phone: count((row) => !row.raw_phone),
    email_case_or_whitespace_variants: count((row) => row.raw_email.startsWith(" ")),
    alternate_email_same_phone_candidates: count((row) => row.raw_email.startsWith("alternate")),
    name_city_review_candidates: count((row) => !row.raw_email && !row.raw_phone),
    registrations_with_opt_out_evidence: count((row) => !row.opt_in_evidence.marketing_email_opt_in),
    repeated_email_registrations: registrations.length - new Set(registrations.map((row) => row.raw_email.trim().toLowerCase()).filter(Boolean)).size,
    scans_repeat_qr_token_for_same_event: 140,
    ticket_orders_refunded: orders.filter((row) => row.payment_status === "refunded").length,
    ticket_orders_pending: orders.filter((row) => row.payment_status === "pending").length,
    ticket_orders_cancelled: orders.filter((row) => row.payment_status === "cancelled").length,
  },
  injected_source_row_ids: {
    registrations_missing_email: registrations.filter((row) => !row.raw_email).map((row) => row.registration_id),
    registrations_missing_phone: registrations.filter((row) => !row.raw_phone).map((row) => row.registration_id),
    email_case_or_whitespace_variants: registrations.filter((row) => row.raw_email.startsWith(" ")).map((row) => row.registration_id),
    alternate_email_same_phone_candidates: registrations.filter((row) => row.raw_email.startsWith("alternate")).map((row) => row.registration_id),
    name_city_review_candidates: registrations.filter((row) => !row.raw_email && !row.raw_phone).map((row) => row.registration_id),
    registrations_with_opt_out_evidence: registrations.filter((row) => !row.opt_in_evidence.marketing_email_opt_in).map((row) => row.registration_id),
    repeat_scan_pairs_same_contact_event: Array.from({ length: 140 }, (_, index) => ({ first_scan_id: index + 1, repeated_scan_id: index + 361 })),
  },
  identity_expectations: [
    { pass: 1, rule: "Exact normalized email", outcome: "automatic link" },
    { pass: 2, rule: "Email absent; exact normalized phone", outcome: "automatic link" },
    { pass: 3, rule: "Same normalized phone and different emails", outcome: "link and flag" },
    { pass: 4, rule: "Same normalized name and city, no email/phone in common", outcome: "review queue; no automatic merge" },
    { pass: 5, rule: "No match", outcome: "mint a new CRM contact" },
    { pass: "QR", rule: "Synthetic credential token binding", outcome: "separate deterministic check-in mapping" },
  ],
  expected_registration_resolution: {
    pass_counts: identitySimulation.passCounts,
    linked_source_row_ids_by_pass: Object.fromEntries(Object.keys(identitySimulation.passCounts).map((method) => [method, identitySimulation.links.filter((link) => link.match_method === method).map((link) => Number(link.source_row_id))])),
    pass_4_review_source_row_ids: identitySimulation.review.map((row) => Number(row.source_row_id)),
  },
  caveats: ["Phone fixtures are deliberately non-routable synthetic values.", "The course guide's five matching passes are used in their prescribed order.", "QR token binding is not treated as an identity-deduplication pass."],
};
await writeFile(resolve(dataDir, "ground_truth.json"), `${JSON.stringify(groundTruth, null, 2)}\n`, "utf8");
console.log(`Generated ${output.length} CSV files and ground_truth.json in ${dataDir}`);
