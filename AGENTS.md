# Shushrusha development controls

- Read COMPLIANCE.md and OPERATIONS.md before changing this project. Update both when applicable. Track each affected control, evidence and remaining gap.
- Use synthetic fixtures. Keep credentials, patient records, exports, keys and database copies out of version control and external services.
- Enforce permissions in the backend. Separate administration, clinical approval, financial actions and release. Never disable controls for development convenience. Do not introduce multi-organization sharing without isolation controls and tests.
- Preserve historical approvals, invoices, configurations and logs. Require explicit authorization for destructive operations. Use reviewed migrations, a tested backup, reconciliation and a rollback plan.
- Do not invent clinical rules, reference limits or legal requirements. Escalate clinical or regulatory decisions to the responsible professional. Clarify conflicts before implementing unsafe changes.
- Test permission denials, validation, audit evidence, upgrades, concurrency, critical result handling and recovery as applicable. Document skipped tests and failures. Do not assert compliance, certification or clinical readiness from software test results.
