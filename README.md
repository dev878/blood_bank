## Objective
Build a system for a blood bank where donors can register, blood banks can track donations and inventory by blood type, and hospitals can request urgent blood units with notifications.

## Timeline
3 hours (subject to adjustment at the company's discretion).

## Goals
- Deliver a functional, end-to-end donor, blood bank, and hospital workflow for registration, donation tracking, inventory visibility, and urgent requests.
- Demonstrate engineering workflow, commit discipline, and documentation quality.

## Core Features (MVP)
- Donor registration and profile lifecycle management.
- Blood bank workflows to record donations and manage inventory by blood type.
- Hospital request flow for urgent blood units with notification handling.
- Inventory visibility and prioritization for urgent requests.
- Internal notes or operational context for blood bank staff (not hospital-facing).

## Functional Requirements
- Support donor onboarding, donation recording, and inventory updates.
- Enable hospitals to create and track urgent requests.
- Provide visibility into inventory availability by blood type and request status.
- Offer ways to locate and organize donor, inventory, and request records.
- Maintain an auditable record of key changes.

## Non-Functional Requirements
- Maintain consistent UX and responsive UI for desktop and mobile.
- Use clear error handling and validation feedback.
- Follow secure coding practices and role-appropriate visibility.
- Ensure code readability and maintainability.

## Illustrative User Flows
- Donor registers and the blood bank confirms eligibility and records a donation.
- Blood bank updates inventory after donation intake and reviews current stock.
- Hospital submits an urgent request and receives status updates and notifications.
- Blood bank fulfills a request and records fulfillment details and status changes.

## Testing Expectations
- Unit and integration tests are strongly encouraged, with a clear test command documented in `README.md`.

## Suggested Microservices (Optional)
- Donor Service: manage donor registration and eligibility workflows.
- Inventory Service: record donations, manage blood unit availability, and track stock by blood type.
- Request Service: manage hospital requests and fulfillment status.
- Notification Service: send urgent alerts and request updates.

## Key Technical Opportunities (Optional)
- Postgres for donors, inventory, requests, and audit history.
- Redis for caching inventory views and urgent request queues.
- Queue for asynchronous notifications and request updates.
- Frontend for donor, blood bank, and hospital experiences.
- Docker Compose for local orchestration of services.

## Stretch Opportunities
- Eligibility and deferral tracking with reminders.
- Expiry and shelf-life management with automated alerts.
- Geolocation-aware routing of urgent requests to nearby banks.
- Analytics for donation trends and fulfillment latency.

## Delivery Approach (Required)
Students are expected to follow a disciplined development workflow. These practices are part of the evaluation:
- Discovery: clarify requirements, list assumptions, define scope.
- Planning: define milestones and a task breakdown.
- Implementation: write small, incremental commits with clear intent.
- Verification: run tests and check critical flows.
- Documentation: maintain clear and complete repository documentation.
- Review: use AI responsibly and record AI review notes for each commit.

## Repository-Based Practical Exercise
The main exercise is an individual practical implementation activity. Every participating student must work through a repository under the designated organization.

Evaluation will be primarily based on the contents of the repository, the quality and sequence of commits, the associated documentation, and the final state referenced by the submitted commit ID.

## Repository Rules
- Students must commit their work regularly to the repository. Work that is not reflected in the repository may be treated as non-existent for evaluation purposes.
- The final evaluated submission will be tied to a specific commit ID declared by the participant.
- The Loom demo video must correspond to the exact repository state represented by the submitted commit ID.

## Mandatory Repository Structure and Documentation
Every repository must include complete and readable documentation within the repository itself. At a minimum, the following items are mandatory:

### Required Items and Expectations
- `README.md`: clear setup and execution instructions so that a reviewer can spin up the project locally, install dependencies, configure required steps, and run the application without guesswork.
- Development documentation: describe implementation approach, technical decisions, milestones, challenges, trade-offs, and evolution of the solution.
- Feature documentation: describe what has been implemented, which features are complete, which are partial, and how implemented capabilities address the problem statement.
- Design philosophy: explain the design philosophy or engineering approach used (e.g., simplicity-first, modularity, rapid validation, automation-first, robustness, user-centered flow).
- Business or domain understanding notes: document business context, user assumptions, business rules, domain constraints, and decision logic inferred or applied.
- AI review files for commits: for each commit made by the student, there must be a corresponding AI review file that records AI-assisted review, reflection, or assessment for that commit.

## Commit Discipline and Change Traceability
Commit quality is an explicit evaluation parameter. Students are expected to work in disciplined, incremental steps rather than with bulk, last-minute changes.

- Commits must be meaningful, incremental, and properly described.
- Commit messages should clearly indicate what changed and why.
- Large, vague, or last-minute bulk commits may attract negative evaluation.
- Students must maintain a clear mapping between work done and repository history.
- For every commit, the student must prepare or maintain a corresponding AI review file that captures review notes, AI-assisted critique, or reflective analysis for that commit.
- The AI review record should help reviewers understand how AI was used responsibly, what was accepted or rejected, and how decisions were refined.

### Suggested Commit Practice
- Make commits at logical checkpoints rather than only at the end.
- Keep messages specific, for example: "Add authentication flow and session middleware" rather than "updates".
- Use documentation commits whenever major design, feature, or domain decisions change.

## Evaluation Notes
Students will be judged on both the final implementation and the development process. Adhering to the expectations in this document is required and directly impacts evaluation.