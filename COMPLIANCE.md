# Shushrusha laboratory implementation tracker

Review date 21 December 2026 · Windows single-site installation · Next.js export and Python service

**Development mode** — The local launcher skips test template verification for synthetic work. Only technicians create catalog entries. Existing tests are usable without a verification checkbox. Formal verification remains required outside development. See OPERATIONS.md.

**Release decision — controlled evaluation only.** The hospital has not accepted this build for clinical use. Code tests cannot validate patient consent, clinical ranges, personnel qualifications, accreditation, legal applicability, or physical security. A completed checkbox covers only the named change. Open items remain open even if the app has a related screen.

## First use after migration

1. Use **Start PathLab.cmd** under the original Windows account. Use the local address http://127.0.0.1:4180. Do not start the retired Node server. Refresh any open browser tabs.
2. The designated administrator signs in with username **master** and the previous master password. Leave the PIN field empty on this first step. Use a trusted workstation in private. If others knew this password, restrict workstation access and supervise the handover before enrollment.
3. Enter your full name and a new personal password of at least 12 characters. Choose and confirm a six-digit PIN within five minutes. Subsequent logins require that same PIN. Password and PIN are both knowledge factors. This does not meet a multi-factor requirement.
4. On the master account, open the **Manage** tab. In **Staff & permissions**, select **Add employee** and use the popup to create one named login per employee. The old shared User login is not imported. Issue temporary passwords privately. Employees change them at first login. Technicians also choose a six-digit PIN. Confirm the employee's appointment, registration, qualifications and permitted scope independently before assigning the role. Never share the administrator login.
5. In **Manage → Backup & recovery**, make a portable backup with a unique passphrase of at least 16 characters. Escrow the passphrase separately and move the encrypted file to hospital-controlled separate storage. Treat downloads and printouts as confidential.
6. Have the authorized technician verify catalog methods, units, numeric settings, limits and reference notes in **Tests → Edit**. Configure critical thresholds only with documented laboratory approval. Test with synthetic cases before clinical release. Do not mark a template verified merely to clear a warning.

| Role | Current scope |
|---|---|
| Administrator | Overview, directory, finance, staff, fees, catalog proposals, privacy requests, audit, backups. No clinical approval or patient order creation. |
| Technician | Orders, billing, samples, result entry, critical communications, catalog verification, approval, signing, release and amendments. Requires documented signing authorization. |

## Phase 1 — Accounts, privacy and storage

- [x] Individual usernames, Argon2id password storage, legacy master password check during enrollment, separately salted and hashed reusable six-digit PIN for administrator and technician, temporary password change, reset, disable and immediate server session revocation.
- [x] Single active session per login, configurable absolute session lifetime from 5 to 480 minutes, heartbeat and expiry handling. In-memory request and login throttling. Local host and origin validation, JSON size limits, no-store, restrictive framing and content headers.
- [x] Record-specific result retrieval with administrative result masking. Search by name, bill, report, phone and registration date. Staff lists limited to recent, unfinished and selected visits. A signatory also sees unreleased visits. A selected clinical record can load linked, released history.
- [x] SQLite tables for patients, catalog, employees, orders, samples, invoices, historical payment entries, archives, request IDs and audit. Foreign keys, version checks and serialized transactions. Stable patient, order, sample, invoice, report and verification identifiers. Whole INR only.
- [x] Authenticated encryption of sensitive payloads, including employee credentials and archived PDFs. Windows profile protection for the wrapping key. Independent integrity checks on the audit chain.
- [x] Record service purpose, collection basis, notice reference, time, actor and guardian information for minors. Directory corrections keep historical visit details. Administrative access, correction, grievance, erasure, hold and incident request register with recorded resolutions. Export by individual patient ID.
- [ ] Hospital privacy lead — approve actual notices, consent evidence, guardian verification, withdrawal, complaint deadlines, correction review and identity checks before export. The register does not execute erasure. No marketing workflow.
- [ ] Engineering — enforce additional record assignments and purpose limits, paginate large lists, strengthen password and PIN recovery, role reauthorization and named backup administrators. A privileged administrator can provision technician accounts with signing access. Independent credential verification and dual authorization are still organizational controls.

## Phase 2 — Clinical workflow and report integrity

- [x] Create one sample per distinct specimen on an order. Record actor and time on collection, processing, rejection, recollection and outsourcing. Rejection requires a reason and clears affected draft results. Recollection creates a new linked sample.
- [x] Save incomplete results, resume from Pending reports on non-master accounts, show missing subtests, distinguish pending verification from clinical approval. Approved and released are separate. Receipt of payment cannot grant approval.
- [x] Numeric validation and optional inclusive low/high critical limits per measurement. Record recipient, acknowledgement notes, employee and time. Recheck critical flags on the server. New results invalidate the current acknowledgement.
- [x] Clinical catalog changes require signatory verification. Existing drafts can explicitly apply verified configurations with compatible codes and specimen. Results are locked on approval. Clinical approval requires all values, processed samples, verified configurations and required communication.
- [x] Generate an official PDF from server data on approval. Store the encrypted PDF and snapshot, approving identity, credentials, timestamp, version and verification ID in an insert-only archive. Authorized release enables official download and printing. The preview and draft PDF use a separate browser renderer. The official layout is simpler and does not include trend graphs.
- [x] An amendment requires a reason, withdraws release and preserves previous versions. The authorized technician reviews earlier results, approves the new version and explicitly releases it again. Previous versions are excluded from current patient delivery.
- [ ] Laboratory director — validate every test definition, range, unit, age/sex applicability, method, instrument, critical threshold, calculation and display against signed reference cases. Verify clinical scope by discipline. No automatic diagnosis or generated results.
- [ ] Engineering — structured age bands, method and instrument selection, validated formulas, coded qualitative results, specimen label printing, multiple tubes of one type, outsourced result import, automated critical escalation and acknowledgement deadlines. No automatic inference that an observed value is clinically safe.
- [ ] Quality lead — adjudicate legacy records. Never fabricate missing collection times or signatures. Old completed records have no new archived signature. Old single-result panels cannot be mapped automatically to multiple results. Keep original documentation and follow an authorized re-entry or amendment process. Historical rendering, full PDF comparison, multilingual text, printer validation and external verification remain open.

## Phase 3 — Finance, audit and continuity

- [x] Invoice snapshots, discounts, credit notes and billed totals. No payment or refund entry. Historical payment entries are preserved.
- [x] Actor-based encrypted, chained event log with database triggers against updates and deletes. Includes login/session events, selection, searches, result positions changed, staff actions, clinical workflow, exports, document requests and configuration actions. Manage shows recent events. A print event means the app received a request, not proof of physical printing.
- [x] Automated local encrypted backups at startup and hourly while running. Verify database integrity, foreign keys, audit chain and report archive decoding. Separate portable passphrase-protected export. Restore utility refuses an existing target folder.
- [ ] Accounts lead — validate invoice numbering, tax handling, credit notes, discount limits, cancellations, external reconciliation and formal signed day close. Collections are handled outside the app.
- [ ] IT — protect legacy databases, downloads, print spool, browser profiles, recovery keys and workstation. Some database indexes, IDs, totals and timestamps remain readable. Enable disk encryption and hospital-controlled Windows ACLs. Windows profile protection cannot isolate users sharing one unlocked Windows session.
- [ ] IT — approve a retention schedule per record type, backup rotation and capacity monitoring. No automatic medical record destruction, backup expiry or anonymization is enabled. Local snapshots accumulate. The hold register must be reviewed manually before any administrative deletion.
- [ ] IT — schedule off-device copies and recovery drills, assign responsibilities, set acceptable data loss and downtime, set external alerts, monitor availability and disk space, and document incident contacts. No point-in-time recovery or automatic off-site replication.

## Phase 4 — Requirements map and remaining assurance

| Rule | Current assessment | Remaining work or condition |
|---|---|---|
| 1 General | Partial | Hospital counsel and quality lead must determine current India and Maharashtra obligations, accreditation scope and quality procedures. No accreditation claim. |
| 2 Privacy | Partial | Phase 1. Validate notice versions and evidence, patient identity, linked exports, guardian process and eligible erasure. |
| 3 Authentication | Partial | Phase 1. Controlled lost-device recovery, persistent lockout alerts and employee lifecycle reviews. |
| 4 Access | Partial | Role checks are server-side. Add independently approved scope assignments and stronger database separation. No independent database user per employee. |
| 5 Tenancy | Conditional | Single site only. No shared hosting until independent tenants, policies, storage and isolation tests exist. |
| 6 Integrity | Partial | Transactions and distinct tables exist. Nested results and configurations still use encrypted JSON. No high-volume qualification. Duplicate request tokens are rejected, not replayed with a cached response. |
| 7 Samples | Partial | Phase 2. Add specimen labels, advanced routing and pre-analytical quality controls. |
| 8 Results | Partial | Phase 2. Laboratory validation and structured method-specific configuration outstanding. |
| 9 Approval | Partial | Phase 2. Validate releases, signatory eligibility, amendment delivery notifications, document fidelity and any required digital signing. |
| 10 Audit | Partial | Add protected remote anchoring, granular field history, retention, review filters, privileged support logs and alerts. Local chaining cannot detect all rollback or deletion by an OS administrator. |
| 11 Security | Partial | Loopback HTTP only. No network exposure. Require TLS and production server controls before LAN use. Security review, CSP tightening, dependency scanning, patch policy and penetration testing remain open. |
| 12 Files | Partial | Official versions are private. Secure downloaded copies separately. No public patient file links or uploads. |
| 13 Messaging | Deferred | No SMS, email or WhatsApp implemented. Obtain delivery consent and verify recipients before introducing any service. |
| 14 Finance | Partial | Phase 3. Tax and legal document workflows require accountant approval. |
| 15 Retention | Partial | Register only. Approved retention periods, enforceable holds, deletion, anonymization and backup propagation pending. |
| 16 Recovery | Partial | Local and portable recovery tested using synthetic data. Separate custody, monitoring, recurring drills and hospital recovery targets pending. |
| 17 Incidents | Partial | Incident register and event logs exist. Assign response team, notification procedures, evidence retention, regulator reporting decisions and alert escalation. |
| 18 Testing | Partial | See verification below. Add CI, full endpoint matrix, scale and failure injection tests, staging, independent acceptance and release sign-off. |
| 19 AI | No diagnostic AI | Keep automated diagnosis and automatic approval disabled. Assess any future clinical software changes independently. |
| 20 Providers | Conditional | No external patient processors added. Maintain provider register, contracts, authenticated interfaces and retry controls before integrations. |
| 21 Deployment | Partial | Single local Windows host. Production supervision, TLS, monitoring, disk controls, signed packages, update and rollback testing pending. |
| 22 Offboarding | Conditional | Single hospital. Portable backup and patient export exist. Complete vendor exit procedures, data return, staff termination and deletion records before commercial rollout. |
| 23 Development | Partial | This tracker, AGENTS.md, recovery guide and tests are the baseline. Require review evidence and sign-off for each release. |

## Verification and release evidence

- Build with npm run build. Run npm test for the Edge workflow and backend tests. Use synthetic data only. Test service uses a separate memory database on loopback port 4199.
- backend/test_secure.py covers roles, account disabling, enrollment, old administrator migration, privacy, concurrency, duplicate requests, sample rejection, critical acknowledgement, payment and refund rejection, archive immutability and amendments. It also checks recovery and incorrect passphrases.
- check.cjs exercises individual logins, catalog edits, patient data entry, invoice generation without payment, draft output, clinical verification, release, PDF download, search, patient links, panels and pending work. It does not operate a real printer.
- backend/test_recovery.py exercises both recovery formats with generated fixture data under Windows DPAPI. See OPERATIONS.md for commands.
- Record the build, test date, failures, clinical acceptance cases, reviewer, approvals and rollback plan before each deployment. A passed technical test does not authorize clinical use.

## Implementation evidence · 21 December 2026

- Production frontend build and automated Edge workflow passed. Ten backend tests passed. Concurrency check accepted one of two edits with the same base version.
- Synthetic recovery drill passed with both Windows-profile and portable backups in separate temporary directories. The drill did not replace the installation. The separately archived report bytes were checked across an amendment in the isolated backend suite.
- Side-by-side migration parity checked for four patients, four orders and thirteen catalog entries. SQLite integrity check returned ok. The original files remain on disk and need hospital-controlled archival. First local snapshot generated. Administrator enrollment and clinical sign-off remain pending.
- Software evidence only. No real clinical report, credential enrollment, external delivery, erasure or tax filing was performed on behalf of staff.






## Employee access removal
- [x] Administrator-only removal retires a technician login, removes password and PIN verifiers, revokes sessions and enrollment challenges, and records the action. Prior decisions, archived reports and identities remain attributable. Username reuse and reset of retired logins are blocked.

## Shared notice version
- [x] Administrator-managed notice version with logged changes. Server applies the saved reference on creation and preserves earlier orders. Consent basis remains separate.
- [ ] Hospital administrator to enter the actual approved version and confirm delivery of the applicable notice to patients.


- [x] New order forms preselect Electronic and allow manual changes. Staff must verify the basis against the individual record. Existing saved order references and bases remain unchanged.

- [x] Development mode omits critical communication and its approval requirement. Normal mode still checks critical results. Test coverage includes preservation of stored limits and approval without a fabricated acknowledgement.

## Report progress
- [x] Edit uses the existing reason, revision, withdrawal, approval and release controls. New edits retain whether the preceding version had been released. Browser coverage includes reopening a corrected report after release.


## Processing and consultant approval
- [x] The first nonblank result starts Processing for its specimen when saved. No collection event is inferred. Rejected samples require recollection. Existing receipt events are retained. No new receipt checkpoint is required.
- [x] The administrator assigns the consultant profile to an enabled technician account. Once configured only the assigned login can approve. The approval captures the login, report name, qualifications and image for that revision. An edit withdraws the old signature from the draft.
- [x] Browser tests cover setup, sample progression, early input lockout and approved signature preview. Backend tests include authorization, archive stability and signature embedding.
- [ ] Hospital to verify consultant identity, permission to use the supplied image and any requirements for certificate-based signing. A displayed image does not provide cryptographic signing.


- [x] The Collecting checkpoint reflects entry focus on new and ordered tests. Focus alone creates no collection timestamp or clinical event.

## PDF catalog review

- [x] Imported the 41 templates listed in [CATALOG.md](CATALOG.md), preserved historical snapshots and tested synthetic report generation. Source observations do not populate results. Page 19 spreadsheet errors and page 34 treatment instructions remain outside generated reports.
- [ ] Lab review of transcription, units, inferred specimens, applicability of notes, reference intervals and abnormal flags for every template before clinical use. Confirm faint wording against the source. Set fees and verify billing before use.

## Neon development integration

- [x] Verified TLS with host validation, separate site key and isolated synthetic HTTP enrollment, ordering, approval, reconnection, PDF retrieval, audit and backup verification. The local SQLite site was not migrated.
- [ ] Before clinical use review hosting location, access and retention, least-privilege database roles, key recovery, network outage behavior, concurrent load and a full recovery rehearsal. The Neon launcher currently enables development mode.

## Railway deployment checks

- [x] Verified the production API against synthetic Neon data for origin enforcement, setup protection, session flags, logout and catalog retrieval.
- [ ] Verify the Linux container, hosted proxy, volume persistence, recovery and clinical workflows on the deployed service before use.
