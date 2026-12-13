const stripMarks = (value) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "");

export function normalizeEmail(value) {
  if (typeof value !== "string") return null;
  const result = value.trim().toLowerCase();
  if (!result || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result)) return null;
  return result;
}

export function normalizePhone(value, defaultCountryCode = "34") {
  if (typeof value !== "string") return null;
  const raw = value.trim();
  if (!raw) return null;
  let digits = raw.replace(/\D/g, "");
  if (raw.startsWith("+")) return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : null;
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.length === 9 && defaultCountryCode) digits = `${defaultCountryCode}${digits}`;
  return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : null;
}

export function normalizeName(value) {
  if (typeof value !== "string") return null;
  const result = stripMarks(value.trim().replace(/\s+/g, " ").toLowerCase());
  return result || null;
}

export function normalizeDate(value) {
  if (typeof value !== "string") return null;
  const raw = value.trim();
  let year, month, day;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) [year, month, day] = raw.split("-").map(Number);
  else if (/^\d{2}\/\d{2}\/\d{4}$/.test(raw)) [day, month, year] = raw.split("/").map(Number);
  else return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return date.toISOString().slice(0, 10);
}

function normalizedContact(row) {
  const fullName = row.name ?? row.raw_name ?? row.buyer_name ?? [row.first_name, row.last_name].filter(Boolean).join(" ");
  return {
    ...row,
    emailNorm: normalizeEmail(row.email ?? row.raw_email ?? row.buyer_email),
    phoneNorm: normalizePhone(row.phone ?? row.raw_phone),
    nameNorm: normalizeName(fullName),
    cityNorm: normalizeName(row.city ?? row.raw_city),
  };
}

/** Course guide matching: email, phone when email absent, same-phone conflict flagged,
 * name+city review only, otherwise mint a new CRM ID. Source rows are immutable. */
export function resolveRows(sourceRows, initialContacts = [], existingLinks = [], existingReviews = []) {
  const contacts = initialContacts.map(normalizedContact);
  const links = [];
  const resolvedIds = new Set(existingLinks.map((link) => String(link.source_row_id)));
  const reviewedIds = new Set(existingReviews.map((row) => String(row.source_row_id)));
  const review = [];
  const passCounts = { pass_1_email_exact: 0, pass_2_phone_exact_no_email: 0, pass_3_same_phone_different_emails: 0, pass_4_review: 0, pass_5_new_contact: 0 };
  let nextId = Math.max(0, ...contacts.map((contact) => Number(contact.contact_id) || 0)) + 1;

  for (const source of sourceRows) {
    const sourceId = String(source.source_row_id ?? source.registration_id ?? source.order_id);
    if (resolvedIds.has(sourceId) || reviewedIds.has(sourceId)) continue;
    const row = normalizedContact(source);
    let contact = null;
    let method = "pass_5_new_contact";
    let confidence = "low";
    let reviewFlag = false;

    if (row.emailNorm) {
      contact = contacts.find((candidate) => candidate.emailNorm === row.emailNorm);
      if (contact) { method = "pass_1_email_exact"; confidence = "high"; }
    }
    if (!contact && !row.emailNorm && row.phoneNorm) {
      contact = contacts.find((candidate) => candidate.phoneNorm === row.phoneNorm);
      if (contact) { method = "pass_2_phone_exact_no_email"; confidence = "high"; }
    }
    if (!contact && row.emailNorm && row.phoneNorm) {
      contact = contacts.find((candidate) => candidate.phoneNorm === row.phoneNorm && candidate.emailNorm && candidate.emailNorm !== row.emailNorm);
      if (contact) { method = "pass_3_same_phone_different_emails"; confidence = "medium"; reviewFlag = true; }
    }
    if (!contact && !row.emailNorm && !row.phoneNorm && row.nameNorm && row.cityNorm) {
      const candidate = contacts.find((item) => item.nameNorm === row.nameNorm && item.cityNorm === row.cityNorm);
      if (candidate) {
        review.push({ source_row_id: sourceId, candidate_contact_id: candidate.contact_id, reason: "Same normalized name and city; no email or phone in common.", status: "open" });
        passCounts.pass_4_review += 1;
        continue;
      }
    }
    if (!contact) {
      contact = { contact_id: nextId++, email: row.emailNorm, email_norm: row.emailNorm, phone: source.phone ?? source.raw_phone ?? null, phone_norm: row.phoneNorm, first_name: (source.name ?? source.raw_name ?? source.buyer_name ?? "").trim().split(/\s+/)[0] || null, last_name: null, city: source.city ?? source.raw_city ?? null, merged_into: null };
      const rawName = (source.name ?? source.raw_name ?? source.buyer_name ?? "").trim().replace(/\s+/g, " ");
      contact.last_name = rawName.split(" ").slice(1).join(" ") || null;
      Object.assign(contact, normalizedContact(contact));
      contacts.push(contact);
    }
    passCounts[method] += 1;
    links.push({ source_row_id: sourceId, contact_id: contact.contact_id, match_method: method, confidence, review_flag: reviewFlag });
  }
  return { contacts, links, review, passCounts };
}

export function deduplicateScans(scans, credentialToContact) {
  const resolved = [];
  const attendanceKeys = new Set();
  for (const scan of scans) {
    const contactId = credentialToContact.get(scan.qr_token);
    if (!contactId || scan.revoked) continue;
    const key = `${contactId}:${scan.event_id}`;
    if (attendanceKeys.has(key)) continue;
    attendanceKeys.add(key);
    resolved.push({ scan_id: scan.scan_id, contact_id: contactId, event_id: scan.event_id, confirmed_at: scan.scanned_at });
  }
  return resolved;
}

export function currentConsent(history) {
  const latest = new Map();
  for (const item of [...history].sort((a, b) => new Date(a.recorded_at) - new Date(b.recorded_at) || Number(a.consent_id ?? 0) - Number(b.consent_id ?? 0))) {
    latest.set(`${item.contact_id}|${item.channel}|${item.purpose}`, item.status);
  }
  return latest;
}

export function isMarketable(contact, consentMap, purpose = "marketing_email") {
  return Boolean(normalizeEmail(contact.email ?? contact.email_norm) && consentMap.get(`${contact.contact_id}|email|${purpose}`) === "granted");
}

export function isCompletedPurchase(order) { return order.payment_status === "completed"; }

export function sponsorshipTotal(rows) {
  const unique = new Map();
  rows.forEach((row, index) => {
    const key = row.sponsorship_id ?? `${row.brand_id ?? "brand"}:${row.event_id ?? index}`;
    if (!unique.has(key)) unique.set(key, row);
  });
  return [...unique.values()].filter((row) => ["confirmed", "completed"].includes(row.status)).reduce((sum, row) => sum + Number(row.sponsorship_value_eur || 0), 0);
}

export function buildAudiences({ contacts, attendances, orders, consentHistory, now = new Date() }) {
  const consent = currentConsent(consentHistory);
  const active = contacts.filter((contact) => contact.merged_into == null && isMarketable(contact, consent));
  const dateLimit = (days) => new Date(now.getTime() - days * 86400000);
  const freeToPaid = [];
  const winback = [];
  for (const contact of active) {
    const personAttendances = attendances.filter((row) => Number(row.contact_id) === Number(contact.contact_id));
    const paidCount = orders.filter((row) => Number(row.buyer_contact_id ?? row.contact_id) === Number(contact.contact_id) && isCompletedPurchase(row) && new Date(row.purchased_at) <= now).length;
    const free60 = new Set(personAttendances.filter((row) => row.event_type === "free_run" && new Date(row.confirmed_at) >= dateLimit(60) && new Date(row.confirmed_at) <= now).map((row) => row.event_id));
    if (free60.size >= 3 && paidCount === 0) freeToPaid.push(contact);
    const hasHistory = personAttendances.some((row) => new Date(row.confirmed_at) <= now);
    const recent = personAttendances.some((row) => new Date(row.confirmed_at) >= dateLimit(45) && new Date(row.confirmed_at) <= now);
    if (hasHistory && !recent) winback.push(contact);
  }
  return { freeToPaid, winback };
}

export function segmentCsv(rows) {
  const columns = ["contact_id", "email", "first_name", "last_name"];
  const quote = (value) => `"${String(value ?? "").replaceAll('"', '""')}"`;
  return [columns.join(","), ...rows.map((row) => columns.map((column) => quote(row[column])).join(","))].join("\r\n");
}

export function isControlGroup(contactId) {
  return Number.isInteger(Number(contactId)) && Number(contactId) % 10 === 0;
}

export function resolveCanonicalId(contactId, contacts) {
  const byId = new Map(contacts.map((contact) => [Number(contact.contact_id), contact]));
  let current = Number(contactId);
  const seen = new Set();
  while (byId.get(current)?.merged_into != null) {
    if (seen.has(current)) throw new Error("Merge alias cycle detected");
    seen.add(current);
    current = Number(byId.get(current).merged_into);
  }
  return byId.has(current) ? current : null;
}
