# Three-minute walkthrough · VORTEX CRM

Use your own screen and your own words. Do not read code in the video. Replace bracketed figures with values visible in the live demo after deployment.

## 0:00–0:20 · Business problem

“VORTEX is a fictional Madrid run club with free Friday and Sunday runs, paid experiences and brand partners. The same runner may register with different details or appear in event scans and ticket orders. This CRM gives each person one VORTEX ID while keeping the original evidence.”

## 0:20–1:20 · Show one contact

Open Runners, search for a contact with registration, attendance and order history, then open the profile.

“This is CRM contact VX-[ID]. The timeline combines [registration / attendance / purchase]. The source panel shows which raw rows were resolved and by which rule. QR scans have no email; they resolve through a hashed credential.”

## 1:20–2:00 · Explain identity

“We trim and lowercase email and compare it exactly. If email is absent, we compare normalized phone. If the phone matches but email differs, we link and flag it. A same-name-and-city match goes to review, never automatic merge. If nothing matches, we create a new contact. Email and phone are not the CRM ID.”

## 2:00–2:35 · Show an audience and quality metric

Open Segments, show one live count and explain the 10% control group. Open Data quality and choose one ratio.

“The Free-to-paid audience requires three free-run attendances in 60 days, no completed paid order and current marketing-email consent. The export is built from that same live query. This quality metric is [name]: [numerator] of [denominator], or [percentage].”

## 2:35–3:00 · Close

“The rule that protects the club from a false match is the name-and-city review pass. It leaves uncertainty visible and preserves the source evidence, instead of silently merging two different people.”
