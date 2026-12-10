# Signed contract scope extraction

Source: `references/Grid v2  Upwork contract scope (Phase 1 and Phase 2).pdf`
Pages: 5

> Text extraction is for search and clause comparison. It does not verify visual layout, signatures, or page-level table formatting.

Grid v2 — Upwork contract scope
Parties and specification
Clear Energy engages the Freelancer to build Grid v2 as a web app plus native Android and iOS apps, in
two fixed-price phases of USD 450 each. Grid is Clear Energy's internal system for leads, tasks, field visits
and approvals.
Item 	Detail
Client 	Clear Thermal Energy (OPC) Private Limited (“Clear Energy”), Hyderabad,
Telangana · contact: Lingam Rajender Reddy, Director
Freelancer 	Gaurav Shokhanda , Gauravshokanda2@gmail.com 7017684236
Contract type 	Upwork fixed-price, two milestones (Phase 1 and Phase 2)
Specification 	Grid V101 mockups: “Grid V101 - Web.html” and “Grid V101 - Mobile
App.html”
The two V101 mockup files are the specification. Every screen, field, rule and calculation they show is in
scope for the phase that lists it below. The “What changes on this screen” notes under each mockup
screen are part of the specification.
The Freelancer raises any question about the specification in writing on Upwork before building that
screen. The Client's written answer becomes part of the specification.
Requirements for both phases
These rules apply to every screen in both phases. Work that breaks one of them is not accepted.
Hosting and ownership
• 	All servers, databases, file storage and backups run on AWS in India (Mumbai region). No data is
stored or processed outside India.
• 	Every account is created in Clear Energy's name from day 1: AWS, GitHub, domain and DNS,
Google Play Console, Apple Developer, email and SMS/OTP providers. The Freelancer works
through access the Client grants.
• 	All code is pushed to the Client's GitHub repository at least daily. Code, designs and
documentation become the Client's property on payment (Upwork standard IP terms).
Login and access
• 	Staff sign in by mobile OTP, or by company Zoho email plus a Grid password, with forgot-
password.
• 	Roles: Admin, Manager and Member (“Member” on every screen, never “Employee”). Admin
can create custom roles using the same six access levels, set per page.
• 	A page a role cannot open is not shown to that role at all — never shown as locked.
• 	Retail margin figures (margin per cylinder, margin a month or a year, the margin column) are
shown to Admin only, on every web page and app screen.
Zoho Sign Document ID: DFAD9E812-YG64J2XXI62P_KYGT2AZ6NUXB0UOTKLQS5LYSCBZT10

-- 1 of 5 --

Web and app
• 	The Android and iOS apps carry everything the web has — same data, same features — except
Admin setup (Settings, roles, offices, System activity), which stays web-only.
• 	Every page has its own URL. Full pages replace pop-up screens, as in the mockups.
• 	Web and apps share one backend and one database, so a change on one shows on the other at
once.
• 	The apps work on budget Android phones (Xiaomi/Redmi, Vivo, Oppo, Realme) as well as
iPhones.
Phase 1 scope
Phase 1 delivers Today, Dashboard, Tasks, Leads (with lead follow-ups), Field Activity and the entire
Admin section, working on web, Android and iOS. The Proposal builder is not in Phase 1.
Module 	Included 	Done when
Today 	The day by the hour: follow-ups due, tasks, planned
visits, office check-in; overdue and today counts
A Member, a Manager and an
Admin each see their own
day, matching the mockup
Dashboard 	Role-based figures for leads, pipeline, tasks and field
activity; team view for Managers and Admin
Figures match the underlying
leads and tasks for the same
filters
Tasks 	List and board views, task filters, create and assign,
due dates, priority, calendar, reminders, comments,
attachments, tasks given by me
A task created on the phone
shows on the web at once,
and the reverse
Leads · grid 	Three lead types: Industrial, Retail Business,
SAAS/TEaaS — a tab each with its own figures,
search, filters, sort by any column, Excel import, CSV
download
Each tab lists, filters and sorts
the same as the mockup
Leads · form 	Industrial: plant type, equipment by plant type, fuel,
consumption, live estimate and score. Retail:
business type, vendor, cylinder lines (brand, type,
qty/month, price incl. GST, discount, our price,
discount we offer), deal value, score. TEaaS:
industry, equipment by industry with its own specs,
fuel we supply, current fuel bill, tariffs, tenure,
estimate, score
Every calculation matches the
mockup for the same inputs;
validation messages match
Leads · lead
page
Stage stepper, estimate tiles, contact with call /
WhatsApp / email, activity timeline, notes, edit,
trash
Editing on the lead page
updates the grid, tasks and
follow-ups
Lead follow- 	Follow-up date by stage cadence, linked follow-up 	Moving a stage sets the next
Zoho Sign Document ID: DFAD9E812-YG64J2XXI62P_KYGT2AZ6NUXB0UOTKLQS5LYSCBZT10

-- 2 of 5 --

Module 	Included 	Done when
ups 	task, follow-up thread, overdue and due-today
reminders, via calendar, whatsapp msg
follow-up and its task
automatically
Field Activity 	Check-in and check-out at office and site (GPS, 200
m radius), visit log with notes, photos and voice
note, location during the working day, map for
Managers, offline queue
A half-day test on two budget
Android phones (locked, in
pockets) shows the full route
with no gaps over 15 minutes
Admin ·
Priority
parameters
Score rubric, price basis with monthly history and
from–to dates, follow-up cadence, retail price list
and margins, TEaaS rubric
Changing a value re-scores
every lead
Admin ·
Masters
Plant types, equipment, fuels, TEaaS industry →
equipment
A master change shows in the
lead form at once
Admin · Users
& permissions
Users, roles, custom roles with six access levels per
page
A page a role cannot open is
hidden for that role on web
and app
Admin ·
Offices,
Reporting
timings,
Settings
Offices with location, reporting timings, general
settings
Settings save and apply across
web and app
Admin ·
System
activity, Trash
Audit log of every change; Trash where Members
restore and only Admin deletes forever
Every create, edit and delete
appears in System activity
Open question: whether existing Grid v1 leads and tasks are imported in Phase 1.
Phase 2 scope
Phase 2 delivers every mockup screen not in Phase 1, on web, Android and iOS, built on the Phase 1
login, roles and data.
Module 	Included 	Done when
Proposal builder 	Proposal from a lead (fuel, consumption,
equipment and contact filled in), matching Clear
Energy's existing proposal documents; Manager
approval before it goes to the customer;
reference codes; PDF download
An approved proposal
downloads as a PDF matching
the Client's format; an
unapproved one cannot be
sent
Vendors 	Vendor list, vendor form, vendor page,
documents with expiry
A vendor added on the phone
shows on the web at once
Items and Price 	Item master, quotations by vendor, new-item 	The cheapest quote per item
Zoho Sign Document ID: DFAD9E812-YG64J2XXI62P_KYGT2AZ6NUXB0UOTKLQS5LYSCBZT10

-- 3 of 5 --

Module 	Included 	Done when
comparison 	requests with Admin approval, price comparison
across vendors
matches a manual check
Inventory 	Stock in and out at LB Nagar and Dulapally,
issues and deliveries to customers, serial
numbers for burners, vaporisers and regulators,
Manager/Admin approvals
Stock per warehouse matches
the movements entered
Reports &
analytics
Every report in the mockup, with filters and
Excel/CSV download, using the price-basis
history
Report totals match the
screens they summarise
People 	Team directory and profiles; Grid Score / LQI
assessment as shown in the mockup
Each person's figures match
their leads, tasks and visits
Leave and Leave
appeals
Leave requests, approvals, appeals 	A request flows Member →
Manager → decision, with
notifications
Announcements 	Create, publish, read receipts 	Members get the
announcement on web and
app
Notifications 	Push (Android and iOS) and in-app inbox for
every event the mockups list
Each listed event sends one
notification to the right
people
App store release 	Live listings on Google Play and the Apple App
Store under Clear Energy's accounts
Both apps install from the
stores
Milestones and payment
The contract is worth USD 450 + USD 450 = USD 900, paid through Upwork escrow in two fixed-price
milestones. Each milestone is funded before its phase starts and released only after the Client accepts it.
Milestone 	Amount 	Time 	Released when
Phase 1 	USD 450 	1 week from contract start.
Deadline is December 13
Client accepts Phase 1 after UAT
Phase 2 	USD 450 	Deadline is December 18 	UAT of Phase 2 is complete and accepted
No payment is made outside Upwork. Phase 2 starts only after Phase 1 is accepted.
Delivery, UAT and acceptance
A phase is accepted when Clear Energy's own staff have used it end to end and every defect they log is
fixed.
Zoho Sign Document ID: DFAD9E812-YG64J2XXI62P_KYGT2AZ6NUXB0UOTKLQS5LYSCBZT10

-- 4 of 5 --

What the Freelancer hands over at the end of each phase
• 	Source code in the Client's GitHub repository, with a README to set up and run it.
• 	The web app running on the Client's AWS account in India, on the Client's domain.
• 	Android and iOS builds for testing (Play internal testing and TestFlight) in Phase 1; store listings
in Phase 2.
• 	A one-page admin note: how to deploy, back up and restore.
• 	A 5–10 minute screen recording walking through the phase.
UAT (user acceptance testing)
1. 	The Freelancer marks the phase ready on Upwork and sends the handover above.
2. 	Clear Energy staff test it on web and on their own phones, including budget Android phones,
against the “Done when” column of that phase. They log each defect on Upwork with steps and
a screenshot.
3. 	The Freelancer fixes every logged defect at no extra cost and sends a new build.
4. 	Steps 2 and 3 repeat until no defect is open. The Client then accepts the phase and releases its
milestone.
A defect is anything that differs from the mockups, the rules in this contract or the Client's written
answers to questions.
Changes and support
• 	Anything not in the mockups or this contract is a change request: the Freelancer quotes it, and it
is built only after the Client agrees in writing on Upwork.
• 	After each phase is accepted, the Freelancer fixes defects found in live use for 20 days at no
extra cost.
• 	The Freelancer does not hand the work to anyone else without the Client's written consent.
Signed by:
Lingam Rajender Reddy 	Gaurav Shokhanda
Director 	Freelancer
Clear Thermal Energy(OPC) Pvt Ltd
Zoho Sign Document ID: DFAD9E812-YG64J2XXI62P_KYGT2AZ6NUXB0UOTKLQS5LYSCBZT10

-- 5 of 5 --
