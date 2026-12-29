# SevaiDesk AI — enterprise Figma redesign prompt

You are a senior product designer and design-systems lead. Redesign SevaiDesk AI as an enterprise-grade operator workspace for a Tamil Nadu e-Sevai / CSC / print-shop operator. The result is for a hackathon submission, so it must feel trustworthy, calm, premium and demo-ready within the first five seconds.

## Product context

SevaiDesk AI helps operators prepare government-service applications and complete the surrounding shop work: collect papers, read and compare details, prepare files, answer official-rule questions, fill practice portals through a browser extension, and track applications. It is for operators only, never for citizens. The app is Tamil-first with English available. The server stores no customer data; customer data stays encrypted in the operator's browser vault when the operator chooses to keep it.

Important product truth: AI assists, but the operator stays in control. Passwords, OTPs, CAPTCHAs, declarations and payments are always done by the operator. An official source must always be visible beside any service requirement. A difference between papers is never silently cleared by AI.

## What is wrong with the current UI

The current UI is functional but looks like a sparse internal utility: a thin pale sidebar, mostly white canvas, low visual hierarchy, repeated bordered rows, weak section grouping, and little sense of progress or operational status. The chat, checklist, customer data, document review and portal hand-off do not yet feel like one coherent workflow. The redesign must keep the existing capability and rules while making the experience feel like one confident operations cockpit.

## Design direction

Create a distinctive visual language called **Kolam Operations**:

- Warm ivory workspace background, deep ink text, rich teal as the primary action colour, muted indigo for information, amber for operator attention, and restrained red only for blocking errors.
- Use the existing kolam mark as a refined product signature: small in navigation and status moments, never as decoration everywhere.
- Use soft surfaces, layered cards and subtle separators instead of a wall of 1px boxes. Use depth sparingly: one main workspace surface, one context rail, clear active states.
- Make the app feel closer to Linear / Stripe Dashboard / modern healthcare operations software than to a government form or a generic chatbot.
- Avoid gradients, glassmorphism, neon, excessive rounded cards, oversized marketing copy, decorative illustrations, and anything that resembles an official government seal or certificate.
- Use a strong 8px spacing system, 12px card radius, 44px minimum touch targets, tabular numerals for counts and rupee amounts, and a clear type scale. Support Tamil glyphs with Noto Sans Tamil or Nirmala UI and pair it with a clean sans-serif for English.

## Core information architecture

Keep these destinations, but give them a clearer hierarchy:

1. Agent — the daily workspace and primary landing page.
2. Applications — queue, status, follow-up and completed applications.
3. Customers — encrypted local customer register.
4. Fill forms — browser-extension setup and practice portals.
5. Services — reviewed service catalogue and official sources.
6. Photo & PDF — shop tools.
7. Activity — AI/model/cost/audit timeline.
8. Settings and Help as quieter secondary destinations.

Use a compact left navigation rail on desktop with product identity, a prominent “New application” action, grouped primary navigation, a small “current case” module, AI status, language switcher and account menu. On mobile use a top bar plus a bottom navigation bar, with the current case available from a compact drawer.

## Required Figma deliverables

Build a complete, reusable design system and a high-fidelity prototype. Use Auto Layout, variables and components with variants. Name layers and components cleanly so engineers can implement them.

### Foundations page

- Colour variables: canvas, surface, elevated surface, ink, muted text, border, teal, teal-hover, teal-subtle, indigo, amber, red, success.
- Typography variables for Tamil and Latin: display, page title, section title, body, label, helper, numeric.
- 8px spacing and sizing scale.
- Radius, border and elevation tokens.
- Icon rules using a consistent 1.75px outline icon set.
- Focus, hover, pressed, disabled, loading, success, warning and error states.
- Accessibility notes: WCAG AA contrast, keyboard focus, reduced-motion behavior and screen-reader labels.

### Component library page

Include variants for: navigation item, button, icon button, status badge, progress badge, tabs, segmented control, search/filter toolbar, data table row, customer avatar/initial, document tile, upload slot, source chip, alert banner, info popover, chat bubble, composer, empty state, skeleton loader, confirmation modal, stepper, checklist item, side panel, toast and extension hand-off card.

### High-fidelity screens

Design both desktop 1440×900 and mobile 390×844 for the important screens below. Use realistic but invented data only. Show Tamil as the default language in at least one primary screen and English in the other examples. Never show real Aadhaar/PAN/customer data.

1. **Agent home / zero state**
   - Header: “What does the customer need?” with a compact bilingual supporting line.
   - One large composer with type, voice and paper attachment affordances.
   - Quick-start service cards grouped into Applications and Shop tools.
   - A small “Practice with invented customers” banner.
   - A right-side “Today at the counter” summary on desktop: open cases, awaiting operator, ready to submit, completed today.

2. **Active application workspace**
   - Three-part desktop layout: conversation/work area, checklist context rail, and a slim case status header.
   - The agent conversation should be visually quiet; the operator's messages and AI messages must be distinct without looking like a consumer chat app.
   - Checklist progress should be obvious: ready, needs operator, needs paper, conflict.
   - Keep the current rule: the screen asks one checklist question at a time.

3. **Service brief / reviewed requirements**
   - Clear summary of papers to bring, cost, time and what is unknown.
   - Each requirement row shows “Official source” with a source chip/link and reviewed date.
   - A single paper can cover multiple proofs; surface that as an efficient insight.
   - Make “official source” visibly different from AI assistance.

4. **Document intake and review**
   - Drag/drop or camera upload state, paper thumbnails, document-kind labels, reading status, and file preparation progress.
   - Show a calm “AI is reading papers” state with a privacy explanation behind an Info button.
   - Show a mismatch card with two document excerpts abstracted as “Document A / Document B”, a reason for the difference, and explicit operator actions: choose, edit, or read again. Never make AI's choice look final.

5. **Ready-to-fill review**
   - Customer details card with guessed vs operator-confirmed fields clearly distinguished.
   - Mask sensitive numbers by default.
   - Readiness summary: “5 of 5 ready”, missing details, open differences and file readiness.
   - Primary action: “Fill on the portal”. Secondary action: “Correct details”. Add a clear note that the operator will handle OTP, CAPTCHA, declaration and payment.

6. **Applications queue**
   - Enterprise table with filters for status, service, date and follow-up.
   - Status categories: Needs attention, Ready to fill, Awaiting operator, Submitted, Follow up.
   - Show application number, service, customer initials only, last action, next step and amount. Make rows scannable and keyboard-friendly.

7. **Customer register**
   - Searchable local register with privacy-first empty state and encrypted-on-this-device indicator.
   - Show initials, masked mobile, last service, last activity and a safe “Open case” action.
   - Include import/export states but make it clear that saved forms and jobs hold box names, not customer details.

8. **Fill forms / extension hand-off**
   - Setup stepper: Install extension → Open practice portal → Fill first form.
   - A premium hand-off card explaining what SevaiDesk can fill and what only the operator can do.
   - Practice portal cards must be visibly labelled “Practice — invented portal”.

9. **Photo & PDF tools**
   - Tool grid with search and categories, recent jobs and a prominent drop zone.
   - Tool cards should look like productive utilities, not random shortcuts.

10. **Activity / audit**
    - Summary cards for calls, time, cost and successful runs.
    - A timeline where each step shows model/tool, duration, status and cost without exposing customer content.

11. **Settings / trust**
    - Grouped settings for AI connection, reading papers with AI, speech, data retention, language and account.
    - Put privacy and operator control first. Make the “Read papers with AI” switch understandable and prominent.

12. **Edge states**
    - First-run sign-in.
    - AI off / no API key.
    - Empty queue.
    - Slow reading / retry.
    - Conflicting papers.
    - Portal asks for operator action.
    - Completed practice submission.
    - Mobile layout with bottom navigation and a sticky composer.

## Prototype flows to connect

Connect these flows with realistic transitions and overlays:

1. Agent home → New PAN → service brief → upload papers → conflict review → ready-to-fill review → “Fill on the portal” hand-off.
2. Agent home → “8 passport photos” → tool job card → output ready → print/download actions.
3. Fill forms → practice application → extension panel → “Your turn” for CAPTCHA/declaration → final read-back → submit.
4. Applications → filter “Awaiting operator” → open case → return to next step.

## Copy and localization rules

- Tamil is the default visible language, with concise English equivalents available through the language switcher.
- Keep screen text short. Put explanations behind an Info button.
- Use action-oriented labels: “Review difference”, “Add paper”, “Correct details”, “Fill on the portal”, “Read and confirm”, “Open official source”.
- Do not invent government requirements, fees or eligibility. In Figma, use only the known example service data and label sample data clearly.
- Never use a citizen-facing tone. The user is an operator doing counter work.

## Engineering hand-off

At the end, provide:

- A concise design rationale tied to the current product problems.
- A screen-to-route map for the existing React app (`/`, `/applications`, `/customers`, `/fill`, `/services`, `/tools`, `/activity`, `/settings`, `/prepare`).
- A component-to-existing-code map for `Page.tsx`, `Rail.tsx`, `Composer.tsx`, `Brief.tsx`, `JobCard.tsx`, `NextCard.tsx`, `Review.tsx`, `Checklist.tsx` and `components/form/*`.
- A priority order for implementation: global shell and tokens first, Agent workspace second, review/prepare flow third, Applications/Customers fourth, polish and responsive states last.
- A short list of what must not change: business rules, official-source provenance, privacy boundaries, operator-only controls, one-question behavior, practice-only portal testing, and the rule that only the operator clears differences.

Do not redesign the product into a generic chatbot, citizen portal, marketing landing page, or government-looking website. Make it a calm, high-trust operations cockpit that helps a busy operator move from customer request to checked submission with fewer mistakes.
