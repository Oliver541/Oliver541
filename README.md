# NEXORA Website

A separate NEXORA company website with a private content-management panel.

## Features
- Responsive public website with Projects, Services, Process, Pricing, About, FAQ and Contact sections.
- Private admin panel at `/admin`.
- Editable content stored as `data/site.json` in this GitHub repository.
- Admin changes are committed to GitHub through the server; no database or persistent disk is required.
- AEGIX and SYNO remain separate projects with their own identities.

## Render setup
Create a Node web service:
- Build command: `npm install`
- Start command: `npm start`
- Health check path: `/health`
- Region: Frankfurt
- Plan: Free

Set these environment variables in Render:
- `ADMIN_PASSWORD`: a strong, unique admin password.
- `SESSION_SECRET`: a long random secret (at least 32 characters).
- `GITHUB_TOKEN`: fine-grained GitHub token with Contents read/write access to this repository only.
- `GITHUB_OWNER`: `Oliver541`
- `GITHUB_REPO`: repository name used for this website.
- `GITHUB_BRANCH`: `main`

Do not commit secrets to this repository or share them in chat. After environment variables are set, open `/admin` and sign in.

## Important
The repository contains website source and public content only. Admin credentials and GitHub token must stay in Render environment variables. Keep the existing Polsia website online until this version is tested and ready to replace it.