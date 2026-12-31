# Jain Learning Hub

Jain Learning Hub is a web-based learning platform designed to support
course discovery, student learning, course creation, and faculty review
workflows.

## Live deployment

-   **Frontend:**
    https://jain-learning-hub.jain-learning-hub.workers.dev
-   **Backend API:** https://jain-learning-hub-backend.onrender.com
-   **API documentation:**
    https://jain-learning-hub-backend.onrender.com/docs

> **Status: Deployed pilot / active development.** The application is
> online, while selected integrations and production-hardening tasks
> remain in progress. Deployment does not imply that every feature or
> external integration is production-ready.

## Main capabilities

The repository contains implementation for: - Authentication and
role-based workflows. - Course discovery and student learning. -
Lessons, quizzes, learning progress, and certificates. - Course creation
and faculty review. - Student proposal and supporting-document
submission. - Faculty consent and upload-permission workflows. - Review
and revision workflows. - PostgreSQL support through `DATABASE_URL`.

Exact availability may depend on user role, permissions, environment
configuration, and the current deployment.

## Project team

The project is developed by students across multiple academic years and specializations.

### Third year
| Team member | Programme / specialization | Project responsibility |
|---|---|---|
| Aparna Dhiraj | CE-SE | Project lead |
| Arya Krishna | CS: CE-SE | Frontend lead |
| Danwin Sajith | AI-ML | Backend lead |

### Second year
| Team member | Programme / specialization | Project responsibility |
|---|---|---|
| Haripriya R. | CSE-AI | Backend |
| Prit Thakar | Not specified | Backend and AI |
| Bamrotiya Manthan L | AI-ML | Frontend |

### First year
| Team member | Programme / specialization | Project responsibility |
|---|---|---|
| Ojash Kumar Gupta | CE-SE | Frontend |

## Technology

The project uses a TypeScript/React frontend and a Python FastAPI
backend. The backend uses SQLAlchemy and supports PostgreSQL through
`DATABASE_URL`; SQLite is also used for local development. The frontend
is deployed on Cloudflare Workers and the backend is hosted on Render.

Refer to the current source code and dependency manifests for exact
versions.

## Development status and roadmap

The project is actively being improved. Follow-up areas include:

1.  Auditing course, module, lesson, and quiz management APIs and UI.
2.  Verifying Creator Studio access for users with approved permissions.
3.  End-to-end testing of student learning and faculty review workflows.
4.  Verifying review history and audit visibility.
5.  Configuring and testing production email delivery.
6.  Configuring durable object storage for uploaded files.
7.  Reviewing CORS, authentication, migrations, logging, and deployment
    reliability.

Some items may already be partly implemented. Contributors should
inspect the latest `main` branch and existing routes before creating
duplicate functionality.

## Local development

1.  Clone the repository:

    ``` bash
    git clone https://github.com/Team-Brain-exe/Jain-Learning-Hub-.git
    cd Jain-Learning-Hub-
    ```

2.  Check the project manifests and backend setup documentation for
    current dependency-installation commands.

3.  Configure local environment variables using example files, if
    present.

4.  Run the frontend and backend using the repository's current
    development instructions.

Never commit `.env` files, API keys, database URLs, JWT secrets, storage
signing secrets, SMTP credentials, or other private configuration.

## Testing

Run the frontend and backend test suites before submitting changes. Use
the commands documented in the current package and backend
configuration. Include the commands and actual results in your pull
request.

The latest recorded deployment verification included: - Frontend: 482
tests passed. - Backend: 199 tests passed, with 7 warnings.

These are historical results, not a guarantee that the current branch or
a new change has passed. Re-run tests on the latest code.

## Contributing

-   Create a feature branch from the latest `main`.
-   Keep pull requests focused on one feature or fix.
-   Run `git diff --check` before opening a PR.
-   Include tests, screenshots for UI changes, and notes about
    migrations or environment variables.
-   Do not commit secrets or production data.
-   Coordinate production infrastructure changes with maintainers.

## Deployment notes

The current deployment uses Cloudflare Workers for the frontend and
Render for the backend. The Render PostgreSQL Free database used for the
pilot has a limited lifetime and must be upgraded or migrated before
expiry if the deployment is to retain data. Render free web services may
sleep after inactivity.

File uploads require durable object storage to be configured and
verified before the platform is relied on for production file retention.
Email notifications require valid production SMTP configuration.

## Security and data

Do not use real student or sensitive personal data for local testing.
Report security issues privately to the maintainers rather than
publishing credentials, tokens, personal data, or exploit details in
public issues.

## Repository

Source code, issues, and pull requests:\
https://github.com/Team-Brain-exe/Jain-Learning-Hub-
