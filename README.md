<div align="center">
  <h1>GitDox</h1>
  <h3><em>Generate beautiful, comprehensive READMEs from your repositories with a polished UI.</em></h3>

  <div>
    <img src="https://img.shields.io/badge/status-active-success.svg" alt="Status">
    <img src="https://img.shields.io/badge/TypeScript-React-blue.svg" alt="Tech Stack">
    <img src="https://img.shields.io/badge/build-Vite-646CFF.svg" alt="Build Tool">
    <img src="https://img.shields.io/badge/UI-shadcn--ui-000000.svg" alt="UI Kit">
    <img src="https://img.shields.io/badge/styles-TailwindCSS-38B2AC.svg" alt="Styles">
  </div>

  <h3><em>Tools and Technologies</em></h3>
  <div>
    <img src="https://img.shields.io/badge/-React-61DAFB?style=flat&logo=react&logoColor=000" alt="React">
    <img src="https://img.shields.io/badge/-Vite-646CFF?style=flat&logo=vite&logoColor=fff" alt="Vite">
    <img src="https://img.shields.io/badge/-TypeScript-3178C6?style=flat&logo=typescript&logoColor=fff" alt="TypeScript">
    <img src="https://img.shields.io/badge/-TailwindCSS-06B6D4?style=flat&logo=tailwindcss&logoColor=fff" alt="Tailwind">
    <img src="https://img.shields.io/badge/-shadcn--ui-000?style=flat&logo=radixui&logoColor=fff" alt="shadcn/ui">
    <img src="https://img.shields.io/badge/-Firebase-FFCA28?style=flat&logo=firebase&logoColor=000" alt="Firebase">
  </div>
</div>

## Table of Contents

* [**About**](#about)
* [**Overview**](#overview)
* [**Quickstart**](#quickstart)
* [**Installation**](#installation)
* [**Features**](#features)
* [**Project Structure**](#project-structure)
* [**Environment Variables**](#environment-variables)
* [**Development**](#development)
* [**Deployment**](#deployment)
* [**Contribution**](#contribution)
* [**License**](#license)

## About

GitDox is a web app that analyzes repositories and generates a top‑tier README with a beautiful, centered header, badges, and rich sections. It includes a live preview, editing controls, and optional premium sections (features, structure, roadmap, etc.).

## Overview

- **Tech**: React + TypeScript, Vite, Tailwind CSS, shadcn/ui
- **Docs rendering**: `@uiw/react-markdown-preview` with `rehype-raw`, `rehype-sanitize`, `rehype-highlight`
- **Auth & storage**: Firebase (Auth + Firestore)
- **Routing**: `react-router-dom`
- **Generation**: Google Gemini API with a custom prompt builder

Primary UX is on `ReadmeGenerator` with real‑time preview, style toggles (header alignment, ToC style, logo, emojis), and copy/download.

## Quickstart

```bash
git clone <REPO_URL>
cd gitdox
npm install
npm run dev
```

Open the app at the printed local URL, sign in, and go to the README Generator page. Provide a GitHub repo (e.g. `owner/name`) or select an existing saved project, then click Generate.

## Installation

Prerequisites:
- Node.js 18+
- npm 9+

Install dependencies:
```bash
npm install
```

Start the dev server:
```bash
npm run dev
```

Build for production:
```bash
npm run build
```

Preview production build:
```bash
npm run preview
```

## Features

- Polished README generation with centered header and shields.io badges
- GitHub repo analysis for language, framework, features, and dependencies
- Live markdown preview with syntax highlighting
- Style controls: header alignment, table of contents style, optional logo, optional emojis
- One‑click copy and download
- Auth‑guarded projects with Firestore persistence and regeneration window
- Optional premium sections (features, structure, index, roadmap, contribution, license, acknowledgements)

## Project Structure

```text
src/
  components/            # UI sections (Header, Hero, Pricing, etc.)
  components/ui/         # shadcn/ui primitives and custom widgets
  contexts/AuthContext   # Firebase auth + preferences
  lib/
    firebase.ts          # Firebase bootstrap
    firestore.ts         # Project/README persistence helpers
    prompts/readme-prompt.ts # Prompt builder for Gemini
    utils.ts             # Repo analysis helpers
  pages/
    ReadmeGenerator.tsx  # Main README generation UX
    Dashboard.tsx        # Project list/entry point
```

## Environment Variables

Create a `.env` (or `.env.local`) in the project root and set:

```bash
VITE_GEMINI_API_KEY=<your_gemini_api_key>
VITE_FIREBASE_API_KEY=<your_firebase_api_key>
VITE_FIREBASE_AUTH_DOMAIN=<your_firebase_auth_domain>
VITE_FIREBASE_PROJECT_ID=<your_firebase_project_id>
VITE_FIREBASE_STORAGE_BUCKET=<your_firebase_storage_bucket>
VITE_FIREBASE_MESSAGING_SENDER_ID=<your_firebase_messaging_sender_id>
VITE_FIREBASE_APP_ID=<your_firebase_app_id>
```

## Development

- Lint: `npm run lint`
- Tech stack versions are defined in `package.json`.
- UI built with Tailwind and shadcn/ui components under `src/components/ui`.

## Deployment

Any static hosting that supports Vite builds works (e.g. Vercel, Netlify, Firebase Hosting). Build first, then deploy the `dist/` folder.

## Contribution

Contributions are welcome! Please:
- Fork the repo and create a feature branch
- Keep PRs focused and include screenshots for UI changes
- Ensure the app builds and lint passes

## License

This project is provided under the MIT license unless otherwise noted in the repository.
