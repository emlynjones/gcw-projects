# Process Library

Open **Work → Process Library**. Create named groups, add standard tasks and
optional prerequisite links, and save drafts or publish a version. Published
versions are immutable. Editing starts/replaces the next draft; publishing records
the author and change summary. Duplicate a group to use it as a starting point.
Archive groups instead of removing history.

Instructions and acceptance criteria are copied into project tasks. SOP links
open existing written procedures; linked external documents are not themselves
versioned here.

On either a project or an ad-hoc job, open **Tasks → Apply process**
and choose a published process. Review the tasks and customise fields, staff
assignments and dates.
Include prerequisites or remove the corresponding dependencies. Confirm to create
ordinary tasks, with source group/version labels in the task table. The normal
application is retry-safe. **Apply another copy** explicitly starts a separate
occurrence and holds its retry key until confirmation succeeds.

Define work types in the library, then assign one on a project's process panel.
A published group's suggestion rules may match project/ad-hoc type, current
stage and work type. Conditions within one rule are AND; multiple rules are OR.
Suggestions are computed when reading the project, so all stage-edit entry points
behave consistently. Application is always reviewed. Dismissals persist; dismissed
templates remain available in the manual picker. Publishing rules does not create
tasks. Automatic creation and recurring schedules are not enabled.

When publishing a new version, existing applications expose additions and
field-by-field comparisons of original template, current project and new template
values. Each field can be left for later, replaced, or explicitly kept locally.
Reviewed fields advance independently. Completed tasks default to no changes,
deleted tasks remain deleted, removed template items remain on the project, and
assignments, scheduling and completion never change through template updates.
Dependency changes must pass the existing project, cycle and completion rules.
Application history records who applied/reviewed changes. There is no bulk rollout
or automatic overwrite of existing project tasks.

## Database rollout

The upgrade is additive: eleven process/work-type tables plus a nullable foreign
key and index on Project. Existing tasks receive no inferred provenance. Existing
projects remain unclassified and no work types or template tasks are seeded.
Read-only preflight on 2026-10-17 found 86 projects, 6 tasks and 1 local user.
No existing rows require a backfill.

The upgrade was also verified against an isolated snapshot of the current
database: all original rows in all 24 existing tables matched their pre-upgrade
hashes, and foreign keys remained valid. The live database was opened read-only.

The container entrypoint runs `scripts/upgrade-process-library.mjs` before normal
schema sync. It runs `prisma/upgrades/20261017_process_library.sql` in one
transaction on an existing pre-library database and checks foreign keys. The SQL
adds the nullable classification without rebuilding Project. Fresh databases use
the normal schema sync. Repeated startup is safe; partial installations fail
explicitly. Existing backup databases are never modified.

For a local installation, set DATABASE_URL to the intended application database,
take a normal recoverable database backup, then run:

```sh
node scripts/upgrade-process-library.mjs
npx prisma db push
npx prisma generate
npm run build
```

The schema remains compatible with existing project/task data. Prefer leaving
additive tables/columns in place when rolling application code back. Do not delete
process tables after users have created templates or applied tasks; that would
discard provenance and review history. Restoring a database backup also discards
all changes since that backup and should only be an explicitly chosen recovery.

Optional later work: bulk review across projects, dedicated SOP document versions,
AI-drafted templates, relative-date rules, and explicitly enabled automatic task
creation. None is needed to manage and apply the library.

## GCW generic website project checklists

The user-supplied starter set is kept in
`src/modules/work/templates/gcw-project.json`: six groups and 78 tasks, with
completion criteria and the conditional/bilingual requirements retained. Go live
has Before, Cutover and Same day prefixes. Estimates, assignees, SOP links and
dependencies are left unset so each project can be reviewed on its own terms.

The explicit operator import publishes version 1 using the same application
operation as the library editor. It requires an existing local staff/admin user
for attribution and trusted local access to the target database. TypeScript must
be installed to run this source-level operator tool.

```sh
DATABASE_URL='file:/absolute/path/to/application.db' \
  node scripts/import-gcw-processes.mjs --actor-id LOCAL_STAFF_USER_ID --dry-run

DATABASE_URL='file:/absolute/path/to/application.db' \
  node scripts/import-gcw-processes.mjs --actor-id LOCAL_STAFF_USER_ID
```

The import creates a Website work type if needed. Suggestions are limited to
PROJECT records classified as Website: Client onboarding → Onboarding,
Functionality build → Designs Approved, Content import → Content Supplied,
Final tweaks → Final Tweaks, Go live checklist → Go Live, and optional Aftercare
→ Live. Either projects or ad-hoc jobs can still apply these groups manually.
Existing projects are not reclassified and no operational tasks are created.

Stable source-item identities make reruns safe: imported groups are skipped even
after users rename tasks or groups, publish later versions, or archive a group.
Name collisions without source identity stop the import for operator review.
Existing versions and local edits are never overwritten by this starter import.
It is intentionally not run automatically at container startup. Invoice and
care-plan checklist items are manual operational checks; importing or applying
these templates does not issue invoices or create recurring commitments.

## Checkpoints and the Website MOT

Add **Checkpoint setup** on a template task or an ordinary task. Checkpoints
record a status, typed answers and optional internal notes. Enable **Evidence
required to mark this task Done** only where unresolved checks must block
completion. An authorised “Not applicable” requires a reason. An inaccessible
check stays outstanding. The grade of a checked finding is independent of
whether the check was carried out. Evidence history shows dated changes and
their authors. Archive projects that have evidence or issued reports.

In **Work → Process Library**, choose **Install Website MOT** once to publish
the WordPress starter. The same explicit publication is available from a source
checkout using the operator import with `--website-mot` and optionally
`--dry-run`. It preserves earlier revisions and local edits on repeat runs.
Apply the process to a project or ad-hoc job, entering the site domain in the
review. **Apply another copy** starts a separate MOT for another domain or visit.
The £100 + VAT price is informational and creates no project fee or invoice.

Start with the off-site backup. Under **Tasks → Processes**, open
**Review MOT report** to choose the overall rating, select graded findings and
write the wording the client should see. Disclose incomplete coverage in the
scope note. Saving retains a dated edition. Use **Print report** to print the
A4 document or save it as PDF. Internal answers and notes remain in Work.

For an existing database, take a recoverable database-volume backup and run
`node scripts/upgrade-task-checkpoints.mjs` after the earlier upgrades and
before schema sync. The container entrypoint runs these upgrades on startup.
Existing tasks and process revisions require no backfill. The application’s
JSON backup excludes Work data, including evidence and saved reports.
