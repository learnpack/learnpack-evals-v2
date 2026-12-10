# frontend

Next.js (App Router) + TypeScript + Tailwind + Clerk. Consumes the FastAPI in `../backend`.
Design lives in `../docs/` — **it is the source of truth**. Where development stands today:
`../STATUS.md` (this README describes **how it works**, not what state it is in).

## Stack

- **Next.js 15** (App Router, `src/`) + **React 19** + **TypeScript**.
- **Tailwind** with an in-house shadcn-style UI kit in `src/components/ui/` (no Radix).
- **Clerk** (`@clerk/nextjs`) for identity, invite-only — or **local mode without identity**
  (ADR-0008), behind the same seam.
- **TanStack Query** for data-fetching/server state.
- **react-hook-form + zod** in the scoring form.

## Setup

```bash
cp .env.development.local.example .env.development.local   # local mode: nothing to fill in
npm install
npm run dev                                                # http://localhost:3000
```

To use Clerk instead, remove `NEXT_PUBLIC_AUTH_MODE=local` and fill in the keys (below).

**The name is a mode, not a machine.** Next reads `.env.development.local` under `next dev`
and never under `next build`; a file called `.env.local` is read by both. A deploy builds in
this directory (`task deploy:console`), and an env file fills any variable the process does
not already carry — so under the other name whatever the Netlify site leaves undeclared would
be published from here. `deploy:console` refuses to run while either name a production build
reads is present.

The backend must be running (`../backend`, `:8000` by default) with `ALLOWED_ORIGINS`
including `http://localhost:3000`.

## The doors

`/sign-in` and `/accept-invitation` are the two doors of an **account**, and they are two
because the people arriving at them are in different states: one **has** an account, the
other is being given one. Under Clerk that is literally `<SignIn/>` versus
`<SignUp/>` — an invitation ticket arrives as `__clerk_status=sign_up`, and the sign-in form
cannot complete it. Both take their screen from `src/lib/auth/account.tsx`, so neither page
imports `@clerk/nextjs` itself.

`/enter` is the third door, for somebody holding an **access code** (ADR-0071, ADR-0072). It
belongs to a page tree of its own, `src/app/(code)/`, whose root layout mounts the code
adapter (`src/lib/auth/code.tsx`) where the account tree mounts Clerk — so a browser that
enters with a code never loads Clerk. The middleware decides which tree a request reaches,
and it asks `src/lib/auth/code-routing.ts` first:

- a browser with a code session sees only its assignments: `/evaluations…` is rewritten into
  the code tree (`/code-session/evaluations…`, same address in the bar), and every other path
  sends it back there;
- a browser that once held a code (the `evals_code_device` marker, written by the middleware)
  is sent to `/enter` when its session has ended, instead of to Clerk's sign-in — unless it
  asks for `/sign-in` by name, or holds a Clerk session since;
- `/accept-invitation` is always Clerk's, and with no code cookies at all the middleware does
  exactly what it did before codes existed.

The table in `code-routing.test.ts` pins all of it (`npm test`), and `npm run build` fails if
any chunk of the code tree carries Clerk (`scripts/check-code-bundle.mjs`). Hand out the
`/enter` link with the codes: a fresh browser opening the bare domain has no cookie to be
recognised by, and lands on Clerk's sign-in.

## Local mode: no Clerk (ADR-0008)

With `NEXT_PUBLIC_AUTH_MODE=local` (what `.env.development.local.example` ships) the app does
not use Clerk: `/sign-in` shows the list of local users and you pick one. Switch users from the
header menu — it reloads the page on purpose, so the previous user's query cache does not
survive on screen.

The backend must be running with the matching `AUTH_MODE=local` — if the two disagree every
request is a 401 whose message says so. The list comes from
`GET /dev/identities`, which only exists in that mode, and calls identify themselves with
the `X-Dev-User` header instead of `Authorization: Bearer`.

The list also offers the addresses that were **invited and have never signed in**, badged
`invited` (ADR-0049). Nothing delivers an invitation in local mode, so picking one is how the
registration flow is walked end to end with no accounts and no cloud: the `Assessor` is born
at that first login, already carrying the role and expertise the invitation named.

Any other value — or none — uses Clerk. The seam is in `src/lib/auth/`, and it is a React
context: `context.tsx` declares what every screen asks — `useAuthHeaders`, `UserMenu`,
`useOnUnauthorized` — and the root layout of each page tree mounts the one provider that
fills it. The account tree (`src/app/(account)/`) mounts `AccountAuthProvider` from
`account.tsx`, where `mode.ts` picks the `clerk.tsx` or `local.tsx` adapter; those two also
supply `SignInScreen` and `AcceptInvitationScreen`. **No component imports `@clerk/nextjs`
directly, and only `account.tsx` imports the adapters**; everything else goes through
`@/lib/auth`, so switching modes touches no feature code, and a page tree that does not mount
the account provider never ships Clerk at all.

## Clerk (ADR-0004) — read before the first login

This configuration happens **once per environment** (one Clerk instance = one environment),
before the first login.

Clerk's **default session token carries none of the three claims the backend needs**: `email`
and `name` populate the `Assessor` and decide the first admin's role (`ADMIN_EMAILS`,
ADR-0007), and `email_verified` gates redeeming an invitation (ADR-0049) — matching on an
address the provider never vouched for is a known account-takeover shape. Therefore:

1. In the Clerk dashboard create a **JWT template** (e.g. `learnpack-evals`) with:
   ```json
   {
     "email": "{{user.primary_email_address}}",
     "name": "{{user.full_name}}",
     "email_verified": "{{user.email_verified}}"
   }
   ```
2. Put that name in `NEXT_PUBLIC_CLERK_JWT_TEMPLATE`. The frontend requests the token with
   `getToken({ template })` (see `src/lib/api/hooks.ts`).
3. **The template must exist BEFORE the admin's first login** — otherwise they are born
   `evaluator` and the allowlist does not rescue them.

A template missing `email_verified` does not fail loudly: the login works and the invitation
simply is not redeemed, with a warning in the backend log naming the template.
`../backend/ENVIRONMENT.md` is the whole job for a deployed instance, including which spellings
Clerk accepts; running Clerk against `localhost` with a development instance is
[Clerk against your own machine](../backend/README.md#clerk-against-your-own-machine).

Access is **invite-only**: configured in Clerk (Restrictions → Allowlist / invitations).
Evaluators appear in the assignment picker **after their first sign-in**.

## Structure

```
src/
  app/
    page.tsx                       # redirects by role (admin → /admin, else → /evaluations)
    sign-in/[[...sign-in]]/        # <SignInScreen/> of the active adapter
    accept-invitation/[[...]]/     # the second door — see above
    evaluations/                   # evaluator flow (list + one scoring screen)
    admin/                         # admin console. page.tsx opens on three tasks, then
                                   # what is pending (versions nobody measured, latest
                                   # studies); layout.tsx groups the destinations by task:
                                   #   Evaluate     home, measure (local only: a guided
                                   #                flow, and measure/all with every
                                   #                option), try (one course, a dry
                                   #                run), contents, studies
                                   #   Experts      campaigns, evaluator workload
                                   #   Understand   how-it-works (what is checked, who
                                   #                decides it, what an outcome means,
                                   #                why there is no overall score),
                                   #                instruments (with Publish),
                                   #                assessors (with Ratify)
                                   #   Setup        folded: generators, briefs, datasets,
                                   #                profiles, rubrics, calibration
  components/
    ui/                            # UI kit (button, card, table, dialog, popover, tabs,
                                   # select, collapsible-section, term-hint — the "?"
                                   # beside a term, ADR-0069 — …)
    explain/                       # the explanations how-it-works is made of (the
                                   # evidence ladder, how a criterion is decided, the
                                   # six outcomes, why there is no overall score), and
                                   # explain-button, which opens one in a dialog beside
                                   # what it explains
    evaluator/                     # consume-content (iframe+fallback), score-form,
                                   # declared-data (what the course says about itself, for
                                   # the items resting on it — ADR-0057), how-this-works
                                   # (what an evaluator is told before answering)
    admin/                         # forms (content, campaign, assign), the shared badges
                                   # and palettes (study-status, outcome-badge,
                                   # claim-status), the quote/copy/distribution
                                   # primitives, and the two report renderers —
                                   # study-report/ (a study's) and campaign-report/ (a
                                   # campaign's, ADR-0060), each with its files for
                                   # readers outside the console (export.ts +
                                   # export-readme.ts; ADR-0073, ADR-0074) behind the
                                   # one checkbox panel, file-export.tsx, which also
                                   # chooses CSV files or one workbook (ADR-0075). A
                                   # signed-off study also leaves as two documents,
                                   # study-report/reader/ (one for a researcher, one for
                                   # the team; ADR-0076). Both reports save HTML through
                                   # report-html.ts (pure) + render-offscreen.ts
  lib/
    auth/                          # identity seam: mode.ts + clerk.tsx / local.tsx
    api/                           # client.ts (fetch+headers), types.ts, hooks.ts (TanStack)
    locator.ts                     # decodes an adapter's locator shape into a sentence
    extraction.ts                  # whether a course was read, out of profiles+capabilities
    courses.ts                     # how a course is written wherever one is read: the admin
                                   # sees the name + the id, the evaluator never the id
                                   # (ADR-0059)
    datasets.ts                    # set math over a dataset's version line (ADR-0058)
    csv.ts                         # files the reader saves: CSV quoting, BOM, filenames,
                                   # free text on one line, several downloads from one
                                   # click, and a report's tables packaged as CSVs or as
                                   # one workbook (ADR-0075)
    xlsx.ts                        # tables as one Excel workbook, written by hand: a
                                   # stored zip of XML, text never a formula
    scale.ts                       # the words an expert answers with — shared by the form
                                   # and the campaign export, so they cannot drift
    versions.ts                    # courses grouped by the version that made them, and
                                   # which versions a study has actually measured
    generator-declaration.ts       # whether a package's own declaration agrees with the
                                   # one the operator made for a batch
    course-list.ts                 # the course URLs a .csv names, read as forgivingly as
                                   # the CLI reads the same file
    course-import-run.ts           # one import of a list of courses: the loop, held
                                   # outside the page so leaving it does not blind the run
  middleware.ts                    # protects everything but the two doors (Clerk or the
                                   # local cookie)
```

`src/lib/api/types.ts` mirrors the FastAPI contract. Most of it is snake_case, 1:1 with the
routers' `response_model`s. The **composed-on-read projections are the exception** and are
camelCase: readiness, fitness, the criterion record and the report document are
`dict[str, Any]` on the backend with no `response_model` to mirror, so those types are the
frontend's own statement of what it expects — nothing checks them but the reader.

## Theme

Light, dark, or whatever the device is in — `system` is the default, and choosing one of the
other two is choosing against the device, so it is remembered in the browser and wins from then
on. The choice is per browser: nothing about it reaches the backend.

`components/theme.tsx` holds the provider (`next-themes`, `attribute="class"`), which writes
`dark` onto `<html>` **before the first paint** — the one part that cannot be written in React,
and without which every load of a dark session flashes white. Tailwind is already configured for
it (`darkMode: ["class"]`) and both halves of the palette live in `app/globals.css`, so
components paint in either theme by using the tokens (`bg-background`, `text-muted-foreground`,
`border`) and nothing else.

The control is `components/ui/theme-toggle.tsx`, one button cycling light → dark → system, and
it lives in `AppHeader` — the one chrome every screen inside the app mounts. The two doors
(`/sign-in`, `/accept-invitation`) have no header and carry no toggle; they follow whatever was
chosen or whatever the device says.

Two surfaces paint themselves rather than through our tokens and are told the theme separately:
the toaster (`ThemedToaster`) and Clerk's widgets, through `useClerkAppearance()` in
`lib/auth/clerk.tsx` — on the widgets, not on `ClerkProvider`, which wraps `<html>` and sits
above the theme.

## Content iframe

LearnPack courses **allow embedding**, so the evaluator consumes the content without
leaving the app. But embedding depends on the site serving each course —
`X-Frame-Options`/CSP `frame-ancestors` block it silently and the iframe just stays
blank — so step 2 (`components/evaluator/consume-content.tsx`) always has a net: it tries
the iframe and, if no load is reported within ~3.5 s, shows a "cannot embed" notice; the
**"Open in a new tab"** button is always visible. If a course served from another domain
shows up, check that it still works.

The frame is also **served in the theme the console is in** (ADR-0066). The course platform
takes a `theme` query parameter next to the `iframe=true` that hides its own language and theme
controls, and it reads it once, while the player boots — there is no way to tell a course that
is already loaded, so changing the theme with a course open reloads it. Nothing is lost by that
and the evaluator keeps their place. Two things inside the course stay dark whatever the theme,
because the player pins them: code blocks and the embedded editor. **"Open in a new tab" keeps
the plain URL** — a course in its own tab is its own, switch included.

## Deploy (Netlify)

- **Published from a developer's machine, never from a push**: `task deploy:console`
  (`netlify deploy --build --prod`), or `deploy:console:preview` for a draft URL first. Netlify
  does not build this repository — it is private, and its organisation's GitHub App is not ours
  to install — and a release is an act somebody performs anyway.
- `netlify.toml` lives here and the CLI runs here: the deploy reads the bundled edge functions
  from `.netlify/` under the directory it is run from, and the Next.js runtime writes them
  next to the build, so the two directories have to be one — or the Clerk middleware is left
  out of the deploy without a word. Plugin `@netlify/plugin-nextjs`.
- Env: `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `NEXT_PUBLIC_API_URL`,
  `NEXT_PUBLIC_CLERK_JWT_TEMPLATE`, `NEXT_PUBLIC_CLERK_SIGN_UP_URL=/accept-invitation`. All of
  them are read at **build** time, so changing one needs a redeploy.
- Add the Netlify origin to `ALLOWED_ORIGINS` in the backend, **first**: that entry is also
  where Clerk's invitation link lands.
- The whole order, once per instance: [`../backend/ENVIRONMENT.md`](../backend/ENVIRONMENT.md).

## Courses read by generator version

`/admin/contents` opens grouped by the version that made each course, because that is the
grain a study measures. A card says what that version brought — courses, briefs, how
many were read — and carries the two acts that start from there:

- **Measure this version** links to `/admin/studies/new?versions=<id>`.
- **Compare with…** offers every other version with the number of briefs **both**
  answered, zero included and in amber. It is the earliest point at which anyone can see
  that two versions are not answering the same work; the study is not refused, because a
  cross-format A/B is deliberately legitimate (ADR-0044 §7).

The link carries the versions and nothing else. The study's name and its briefs are
derived where it lands (`app/admin/studies/new/page.tsx`), so how a dataset is composed is
decided in one place rather than encoded in a query string. The briefs prefilled are the
**union** of what those versions answered — the form's own per-version counts and its unpaired
warning are what tell the reader the rest.

Two things a card says that nothing else does: courses with **no brief** can never enter
a study, and the **unknown generator** group can never be measured, since a study names the
versions it measures (ADR-0024, ADR-0044 §6). Its courses are attributed in the flat **List**
view, which also keeps the format/generator/version filters.

Every view calls a course by the name its package declares, with the `external_id` under it —
the name is what a reader recognises, the id is what they type into a command (ADR-0059). A
course whose package declares no name, or one registered before the name was kept, shows the
id alone until `backfill-content-titles` recovers it.

The List is where the two acts that change one course live, and they are not the same shape.
A **generator** is attributed once and never replaced — a generator link is a discovery, so
replacing one would overwrite history (ADR-0024). A **deployment** is declared from the URL
column and may be **redeclared**, because it is a statement about the world right now: a
course moves, and a declaration that could be made only once would leave a dead link with no
repair (ADR-0054). The name is neither act: nobody declares it, discovery reads it, and no
screen can edit it. Both states of the URL column carry the act — the void is filled from `none`,
an existing URL is corrected from the pencil beside it — and declaring the URL a course
already has is refused by the button rather than sent, since the server treats it as a no-op
and writes nothing.

## Registering a generation from a list of URLs

*Add course* registers one, and a generation arrives as a list. `/admin/contents/import`
takes a `.csv` of deployed course URLs and registers every row through the same act
(ADR-0027): one format, one course version, one generator (ADR-0024) and one provenance
declared for the whole file, with identity, artifact list and content hash discovered from
each package.

**Registering this way declares the deployment too.** For a LearnPack package the served root
is the running course, so discovery supplies the consumable URL (ADR-0028) and the courses
arrive assignable — which courses registered from a folder do not, since serving a package's
bytes is not deploying it.

**The file is read in the browser**, by the rules `register-package --from-csv` reads it
with: the first column of each row and nothing else, with a header row, blank lines, rows
behind a `#` and repeated URLs all skipped, and an entry that is not `http(s)` refused
anywhere a header cannot be. Nothing is uploaded — what reaches the API is one ordinary
registration per URL.

**Everything that would fail identically for every row is refused once**, before the first
course is fetched: the missing format, the undeclared generator, the file that names no
course. After that a row that fails is one line of the table and the rest carry on, and
running the same file again finishes it, because an unchanged package is a reported no-op.

**The loop lives outside the page** (`lib/course-import-run.ts`). Each course is fetched,
read and profiled inside its own request, so a long list takes minutes; navigating elsewhere
in the console does not stop it, and coming back finds the same run still moving. Closing or
reloading the tab does stop it, which is what the browser's confirm is for — and nothing is
lost when it does, because what was registered is in the course list and the same file run
again asks for the rest.

**The screen keeps what is running and asks for the rest again.** While a batch runs, what it
was declared to be stops being a form and becomes a line above the table: a control nobody can
use still asks to be used, and stating the fact once also answers *can I start another* by
offering nothing to start. A batch that has **ended** is not work any more — arriving at the
screen forgets it and offers a clean form, since the record that matters is `/admin/contents`
and running the same file again reports the same thing. Before it is forgotten the refused
URLs copy in one click, so leaving costs nothing. A declaration typed but never registered is
forgotten too, which it would have to be anyway: no browser hands back a file it was given.

## Whether a course was read

`/admin/contents` carries an **Extraction** column, because a course that was never read
enters a study all the same and comes back with its criteria unassessed. Three states, and
the middle one is the one that reads oddly until you know the domain:

- **read** — a profile was recorded. Quiet, because it asks nothing of anyone.
- **not read** — no profile exists. Not a failure: automatic profiling declines when no
  adapter claims the format, when nobody has accepted that adapter's extraction yet, or when
  the package cannot be fetched over http (ADR-0029).
- **could not be read** — a profile was recorded as failed; the adapter choked on the package.

The state always comes from the profile row, never from whether the format's extraction is
accepted — `profile-content` profiles by hand regardless of acceptance, so a course in an
unaccepted format may well have been read. Acceptance only explains a *missing* profile.
`/admin/profiles` stays the place that says what to do about either exception.

## Declaring which generator version made something

Every form that asks for one — *Add course*, *Import from a list*, *Import &amp; measure*, the
guided flow when the packages declare no single version, the
attribution act — asks
with the same control (`components/admin/generator-version-picker.tsx`): the lineage, then
its version, with **New** beside it. Versions change often in early development, so
registering one is done wherever it is needed rather than in a screen of its own.

The **lineage** is not creatable there: registering a generator is rare, and the refusal that
stops a typo becoming a second lineage (ADR-0031) needs the undivided attention it gets in
`/admin/generators`.

The control carries the three states of ADR-0024, and *unknown* is one of them — a
declaration, not silence — except in attribution, where naming the version is the whole act.

## Evaluate courses (local mode only)

`/admin/measure` is a guided flow in three steps (ADR-0070), `components/admin/measure-wizard.tsx`:

1. **Folder** — what kind of courses they are (asked only when more than one format is
   accepted), the folder, a scan, and who made them. When the packages agree on the generator
   version they declare, the question is a confirmation (*Yes*, *Choose another*, *Unknown*)
   and nothing is chosen until it is answered (ADR-0024). When several source roots are
   declared, the first segment of the folder path chooses among them. The course version and
   whether a person edited them wait under *More options*, and changing the folder, the
   format, the version or the root asks who made them again. Continuing registers what the
   scan marked as new, minus the courses whose packages declare another generator version,
   which it counts; the list is decided at that click, not at scan time. Courses declared
   *Unknown* are registered, and the flow stops there, with *Start over*: it measures one
   named version.
2. **How thorough** — the instrument, then the assessor, each chosen on cards and never
   preselected (ADR-0042). An assessor's card says how many of the criteria the format can
   supply it decides, and whether it spends model calls (`components/admin/measurement-choice.tsx`).
3. **Start** — a summary, the name, a warning when the version also has courses in a format
   the instrument does not read, and a confirmation worded like the study form's.

Step 2 opens with the batch summary, so a lot that came back unread offers **Read them now**
there too.

It runs on the same logic as the view with every option, so the two cannot disagree about
what an act does: `useImportBatch` for the import, `useSaveAndStart` for the study.

`/admin/measure/all` is that view: one errand in three stretches, top to bottom.

1. **What made these courses** — the generator version, the course format, whether a person
   edited the output.
2. **Where they are** — it browses the source roots the backend declares
   (`LOCAL_SOURCE_ROOTS`, see `../backend/README.md`), previews what registering each folder
   would do, registers the ones you tick, and then says how many of the lot came back read.
3. **Measure** — `StudyForm`, the very same one `/admin/studies/new` renders, prefilled with
   the version declared in 1 and the briefs its courses brought. Composing a dataset in
   a second place would be a second set of rules to keep in step.

That third stretch reads its initial values once, at mount, so the page rebuilds it when the
declared version changes and when a batch finishes — otherwise the courses just imported
would not be ticked. A batch therefore discards anything already typed below it, which the
top-to-bottom order makes rare: you import, and then you scroll down.

Both pages are behind a build-time constant, so they never reach a deployed console — the
scan endpoints answer 404 outside local mode anyway. There the same errand is two screens:
*Courses → Add course*, then *Studies → New study*.

Two things the long view says that are easy to misread as bugs: a folder marked **conflict** needs
the course version bumped (a registered version is immutable, ADR-0005), and an **already
registered** course whose generator is unknown cannot be fixed by registering it again —
re-registering an unchanged package is a no-op, so the row offers the attribution act instead
(ADR-0024).

## The three acts the console performs on the automated path

All three are deliberate, irreversible and recorded with their author, so all three sit
behind a dialog that states what is being committed to rather than asking whether you are
sure.

**Publish an instrument version** (`/admin/instruments`) freezes it: from there any change
is a new version.

**Accept an extraction** (`/admin/profiles`) qualifies the adapter version that reads a
package format (ADR-0012): from there, registering a course in that format reads it on the
spot. It lives on that page and nowhere else, because it is judged over the profiles that
page renders — offering it where there are none would invite a judgement with nothing to
read. Two consequences worth knowing: accepting does **not** go back over courses already
registered, and reading packages by hand is how the samples that earn an acceptance are
produced, so **Read them now** comes first.

Reading is not one of the three — it writes a profile, but it decides nothing and can be
repeated. It is offered per format on `/admin/profiles`, per failed profile as **Try
again** (nothing else ever retries one: the policy stands down when a row exists, in either
state), and over a lot that came back unread on `/admin/measure` (step 2) and
`/admin/measure/all`. Always as an explicit
batch, one request per course, never a cascade.

**Ratify an assessor** (`/admin/assessors`) is what lets an automated assessor's judgments
be *persisted* against one published instrument version (ADR-0019, ADR-0036). Two things
about that page read oddly until you know the domain. Ratification is per
`(assessor, instrument version)`, so a package shows a table of its lineage's versions
rather than a yes/no; and a **draft** is listed with no Ratify button, because its remedy
is publishing it, not ratifying it. When executed criteria have changed since the last
version the assessor ratified, the act comes back asking for a decision **per criterion** —
the dialog lists each one with the `pass_condition` you are confirming the executor still
realizes. That is not a formality: changing an executor is a new assessor version.

## Two happy paths

**Measuring a generator** is the automated one, and it has its own guide:
`../docs/RUNBOOK-measuring.md`. In the console it is the guided flow at `/admin/measure`, and
the result is read on `/admin/studies/[id]`.

**Human evaluation** is the other, and it needs evaluators. In local mode
`task seed:demo` installs them with two courses and an open campaign to work on; with Clerk
they are invited and appear in the picker after their first sign-in.

1. Log in as **admin** → `/admin/contents`: register a course by **package URL** + generator
   + provenance — discovery reads the artifact list from the package itself (ADR-0027), so
   there is nothing to type by hand. With the extraction accepted, registering auto-profiles
   it, visible in `/admin/profiles`. A course registered from a local source declares no
   consumable URL (ADR-0028): it shows as *not deployed* and cannot be assigned for human
   scoring until one is declared from the URL column of the List view (ADR-0054).
2. `/admin/campaigns`: new campaign (quorum, courses).
3. Assign the course to two evaluators in `/admin/campaigns/[id]`.
4. Log in as an evaluator → `/evaluations` → the course and the form side by side → submit.
5. Back to admin → progress `1/1` in the campaign detail, then **Report** for what the campaign
   found (ADR-0060): agreement per item, the panel's profile per dimension, each expert's
   answers side by side, and golden `usable`. A result is read inside its own campaign, so
   there is no cross-campaign scores page; `/admin/workload` answers the one question that
   does span campaigns — who is carrying what.
