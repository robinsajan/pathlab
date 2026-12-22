# Operating the Shushrusha pilot

Read COMPLIANCE.md before rollout. This is a local Windows build. Keep the workstation time synchronized and timezone set to India. Do not share the web port on a LAN. Do not give staff direct access to files, the Windows account, backups or the Windows shell.

## Startup and controlled deployment

Use the same Windows profile that initialized the encrypted database. Open Start PathLab.cmd once. The Python path in the launcher is specific to this machine. For a replacement installation provision Python 3.12, dependencies in backend/requirements.txt, Windows Arial fonts, Node and Microsoft Edge, then update executable paths as needed. Test before moving live data.

The live directory is backend/private. It contains records.sqlite, profile.key and backups. Never relocate just the SQLite file. Windows protects the key using the original profile. The active database stores encrypted payloads. Numeric indices and some accounting columns remain visible to the database operator.

The migration importer reads backend/pathlab.sqlite in read-only mode on first initialization. It copies accounts only for the original master handover, preserves patients, orders, payment histories and catalog, and imports previous event records as legacy evidence. Earlier approvals have no newly generated archive. Legacy files backend/pathlab.sqlite and lab.sqlite can contain unencrypted medical data. Restrict access, retain under the hospital's policy and move them to protected archival storage under authorized supervision. Never restart the former server. No automatic synchronization occurs after migration.

Before each deployment stop new entries, record the last invoice and order, make a portable backup, restore it in isolation, capture the installed code and configuration and get change authorization. Test migrations in a separate environment. Reconcile patient and order counts, payment balances and the latest released report after deployment. If a check fails, stop issuing reports. Preserve both copies and collect evidence. Restore the last compatible code and a verified matching database into a fresh directory. Reconcile intervening orders, payments and releases with the laboratory lead before reopening. Never silently revert to a stale pre-migration database.

## Backup and recovery

Hourly local archives use the original Windows profile key. They are created only while the server runs, including at startup. Check Manage → Backup & recovery after launch and daily. Space consumption grows with each snapshot. No automatic pruning or off-device transfer is enabled. Arrange monitored, encrypted external copies and a documented rotation schedule. A backup on the same disk cannot protect against losing that disk.

A portable export uses its own passphrase and includes the protected database contents and the key needed to restore them. Keep both under separate restricted custody. Use a unique high-entropy recovery passphrase. Do not disclose this to application staff or put it in a command line. Loss of both the Windows key and a usable portable export may make recovery impossible.

Run in PowerShell from the project root. Adjust the source filename to the selected archive. Use a destination that does not exist.

```powershell
$python = "$HOME\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe"
& $python backend/test_recovery.py
& $python backend/restore.py "D:\Restricted\selected.shb" "backend\private-recovery"
```

For a local archive leave the file under backend/private/backups so the recovery utility can locate the original profile.key two levels up. For a portable archive the command prompts for its passphrase and wraps the recovered key for the current Windows profile. The utility verifies integrity before writing to a new folder. It does not switch production or overwrite any existing folder.

An authorized operator should test login, totals, release history, audit checks and sample PDFs in a protected isolated installation. Stop the live service before any approved folder switch. Keep the failed installation separate for investigation. Review account revocations since the backup and invalidate superseded credentials before reopening. Record the archive ID, custodian, start and end times, gaps and acceptance in the recovery log. Define recovery targets and schedule recurring rehearsals with the hospital.

## Incident response

1. Record discovery time, event, reporter and affected systems. Stop unsafe report release and isolate affected devices with the hospital IT lead. Maintain a separate manual continuity log.
2. Disable affected employees, restrict physical access, preserve audit logs and backup evidence. Do not wipe devices. Do not put identifiable patient details in ordinary support channels.
3. Notify the named hospital incident owner, privacy officer and clinical director immediately. Evaluate patient harm and affected report versions. The privacy and legal lead must identify applicable notices, deadlines and regulators under the hospital's current incident plan. The app does not notify authorities.
4. Restore and reconcile in isolation. Validate credentials, document approvals, arrange reissue or patient communication where required and record corrective action. Only an authorized lead should reopen the system.

## Release checks

Run npm run build and npm test before rollout. Run the recovery test from the intended Windows profile. The browser suite uses an isolated in-memory service. Do not run test fixtures against the hospital database. Review the pending sections in COMPLIANCE.md and keep signed validation records outside the application.

## Personal PIN
Admin and Technician accounts choose a reusable six-digit PIN during enrollment. Leave the PIN blank on first login. Keep the PIN separate from the password. A staff reset requires re-enrollment. No master self-service recovery exists. When restoring older backups, check for privileged accounts previously enrolled with an authenticator. Those require supervised recovery before use.

## Billing
Save the order to generate the bill. Print or download from the Bill tab even when results are pending. Total billed reflects discounts and credit notes. Record payments and refunds outside Shushrusha. Historical payment entries remain in the database.

## Workspace navigation
The master account has Overview, Tests, Patient records and Manage. Open Manage to administer staff, referring doctors, backups, privacy requests and audit history. Select Add employee above the staff list to open the account form. Staff use Pending reports to resume work within their assigned permissions.



## Two-role transition
Admin retains the master login. Existing signatories with credentials and PIN access use their current login as Technician. Prior unsigned staff and reception logins are retired. Names remain reserved for historical attribution. No historical signatures or orders are reassigned. Add employee creates only technicians with signing authority. Check the scope of each appointment before provisioning. The same technician can enter and approve results. If independent review is required by the lab, do not use this workflow for clinical release until that control is in place.

## Removing employee access
In Manage → Staff & permissions, choose Disable for temporary suspension. Delete employee permanently retires the login after confirmation. The employee disappears from the staff list and loses access immediately. Their username stays reserved for attribution. Existing decisions and signed reports remain intact. Recent audit events shows employee.remove with administrator, employee and timestamp.

## Shared privacy notice
Admin → Manage → Privacy notice → Save notice. Enter the approved shared version or document reference, never an individual consent ID. Until configured, enter the notice reference per order. After setup the server attaches the saved version to new orders and technicians still record the individual consent basis. Refresh open order screens after changing the version. Existing orders retain the original reference.


## Development catalog mode
Start PathLab.cmd runs backend/main.py with --development. This uses the existing local database. Use synthetic orders only. Technicians add tests with an initial price. Admin can change fees. No verification checkbox or range application is needed in development. Development approvals are identified in the audit and on newly archived PDFs. No clinical verification is inferred. Existing orders retain their captured ranges. Launch backend/main.py without --development for normal verification checks. Review the catalog before clinical use. Changing modes alone does not establish readiness.

## Testing and billing basis
New orders preselect Electronic. Before saving, check the actual documented basis and change the dropdown if needed. The selection itself does not collect consent.

Development mode hides critical limits, alerts and communication controls and skips the acknowledgement step. Use synthetic orders only. Stored limits and previous communications remain intact. Normal mode retains the critical communication workflow.

## Report progress and corrections
The red checkpoint marks the current stage. The next action appears beside it. The tracker shows Processing when any result is entered. Individual samples retain their own histories. Open Sample history for the individual steps. After approval or release, use Edit and enter a reason. Confirming withdraws the current release and opens a separate version branch. Save changes, approve and release the new version. Prior versions remain in history.

## Consultant and report workflow
In Admin → Manage → Pathology consultant & signature, select the consultant’s own active technician login. Enter the doctor’s report name, qualifications and registration. Upload the authorized PNG or JPEG (up to 5 MB), review the preview and save. Reassign before retiring the consultant’s login. Until configured, the existing approval flow uses the approving employee’s name and credentials without an image. After setup only the assigned login can approve. Use synthetic images and data in development.

Add tests and enter results directly, or save an empty order and return later. A nonblank result shows Processing immediately. Save test & bill or Save changes commits the order. Saved partial orders appear in Pending reports. Select New report at the top right to start the next order. Manual collection and processing remain available. Rejected samples require recollection. After saving all results, select Approve report beside Save changes at the bottom of the form, then release the report. Existing samples at Received can go straight to Processing. Approval adds the name and signature to the preview and archived PDF. Release enables official print and download. Editing requires fresh approval. Previous versions retain their original signer.


On a new or ordered test, focusing a result field displays Collecting. This is an on-screen cue only. Typing the first nonblank result displays Processing. Save the order to persist the entered results. Saving without values leaves an uncollected order available in Pending reports.


The top checkpoint line shows progress only. Find sample actions, Save changes, Approve report, Release report, Edit and new visit actions below Billing. Print and download remain beside the document preview.
New report is the large button at the top right. Unsaved changes still prompt for confirmation.

## PDF catalog replacement on 21 December 2026

See [the index](CATALOG.md). The one-time backend/catalog_import.py --apply operation replaced 13 entries with 41 templates. It verified a restore of backend/private/backups/1797850175865.shb before changing the catalog and checked the other data tables byte for byte, including 11 orders and 4 patients. A second backup followed the transaction. Reload open clients. The importer refuses to overwrite later edits on a second run.

For rollback stop entries, back up current state and use the isolated restore procedure above with the pre-import backup on the same Windows profile. Reconcile subsequent activity before switching. Never overwrite later orders with an older database. The database backup does not include the scan images. Keep tests.pdf restricted. Use backend/catalog_import.py --scans with the original PDF and pypdfium2 to rebuild backend/private/catalog. Run backend/test_catalog.py and node check.cjs --pdf against synthetic data after catalog changes.

## Neon Postgres development site

Run npm ci and npm --prefix frontend ci, then install backend/requirements.txt in the Python runtime selected by start-neon.cmd. From the root run neon deploy for the linked project, npm run build and npm run start:neon. The server binds to http://127.0.0.1:4181. The first user creates master and enrolls a password and PIN. Keep the workstation restricted during first enrollment. The original SQLite site remains on 4180 using npm start. No local accounts, orders or patients are imported. Each site has its own session cookie and encryption key.

The server reads DATABASE_URL for pooled requests and DATABASE_URL_UNPOOLED for schema setup from process variables, .env.local or .env in that order. Never expose these to client code. The shushrusha schema is created once. Re-running setup does not upgrade an existing schema. Do not point a different workstation at the database without a recovery plan. Use one service instance. Responses depend on network latency and availability. After interruption check the order before retrying.

Preserve backend/private-neon/profile.key under the original Windows profile. Hourly verified encrypted backups use backend/private-neon/backups. Make a portable backup with a separate recovery passphrase and use the existing isolated SQLite restore procedure to validate it. A Neon branch restore alone cannot recover a lost key. For rollback stop the Neon service and start the original SQLite site. Reconcile any intervening activity separately. The sites do not synchronize.

Run backend/test_neon.py explicitly with the configured Python interpreter for synthetic HTTP tests. It creates a random pathlab_test_ schema and removes that schema at completion. Check for leftover test schemas after interruption.

See [Railway deployment](RAILWAY.md) for production startup, key transfer, persistent storage, verification and rollback.
