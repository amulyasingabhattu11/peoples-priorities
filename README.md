# 🗳️ People's Priorities

**AI Platform for Constituency Development Planning**
Track 1 — Build with AI: Code for Communities (GDG Hackathon 2024)

---

## What It Does

MPs' offices receive thousands of development requests through disconnected channels.
**People's Priorities** consolidates them, uses Gemini AI to classify and cluster similar requests, enriches them with real demographic/infrastructure data, and produces a **ranked, explainable priority list** the MP's office can act on.

Citizens submit via **web form (text, voice, photo)** in **any language**.
MP staff see a live **React dashboard** with ranked clusters, a hotspot map, and explainable scores.

---

## Project Structure

```
peoples-priorities/
├── citizen-app/          # React app — citizen intake form + status check
├── dashboard-app/        # React app — MP office dashboard
├── functions/            # Firebase Cloud Functions (Node.js) — backend + AI
├── specs.md              # Full technical specification
├── firebase.json         # Firebase hosting + functions config
├── firestore.rules       # Firestore security rules
├── storage.rules         # Firebase Storage security rules
├── .env.example          # Environment variable template
└── README.md
```

---

## Tech Stack

| Layer | Technology |
|---|---|
| AI Classification | Gemini 1.5 Flash (`@google/generative-ai`) |
| Embeddings / Dedup | `text-embedding-004` |
| Speech-to-Text | Google Cloud Speech-to-Text |
| Translation | Google Cloud Translation API v3 |
| Backend | Firebase Cloud Functions (Node.js 20) |
| Database | Firestore + BigQuery (demographics/infra) |
| Storage | Firebase Storage (audio/photos) |
| Auth | Firebase Auth (Google SSO + email) |
| Maps | Google Maps JavaScript API |
| Frontend | React 18 + Vite |
| Hosting | Firebase Hosting |

---

## Prerequisites

- Node.js ≥ 20
- npm ≥ 9
- Firebase CLI: `npm install -g firebase-tools`
- A Google Cloud / Firebase project with billing enabled
- APIs enabled: Gemini API, Cloud Speech-to-Text, Cloud Translation, Maps JavaScript API, BigQuery

---

## 🚀 Quick Start (Local Development)

### Step 1 — Clone and set up environment

```bash
git clone https://github.com/YOUR_USERNAME/peoples-priorities.git
cd peoples-priorities
cp .env.example .env
# Edit .env with your actual API keys
```

### Step 2 — Install dependencies

```bash
# Functions backend
cd functions
npm install
cd ..

# Citizen app
cd citizen-app
npm install
cd ..

# Dashboard app
cd dashboard-app
npm install
cd ..
```

### Step 3 — Configure Firebase

```bash
firebase login
firebase use --add          # select your Firebase project
```

Create `.env` files for the React apps:

```bash
# citizen-app/.env
cp .env.example citizen-app/.env
# Edit citizen-app/.env — set all VITE_FIREBASE_* and VITE_FUNCTIONS_URL variables

# dashboard-app/.env
cp .env.example dashboard-app/.env
# Edit dashboard-app/.env — set all VITE_FIREBASE_* and VITE_MAPS_API_KEY
```

Set Cloud Function environment variables:

```bash
# In functions/.env (local dev) or Firebase Secrets (production)
cd functions
echo "GEMINI_API_KEY=your-key" >> .env
echo "GOOGLE_CLOUD_PROJECT=your-project-id" >> .env
echo "BIGQUERY_DATASET=peoples_priorities" >> .env
echo "BIGQUERY_LOCATION=asia-south1" >> .env
```

### Step 4 — Run locally

Open 3 terminals:

```bash
# Terminal 1 — Firebase emulators (functions + firestore + storage)
firebase emulators:start

# Terminal 2 — Citizen app
cd citizen-app
npm run dev
# Open http://localhost:3000

# Terminal 3 — Dashboard app
cd dashboard-app
npm run dev
# Open http://localhost:3001
```

---

## 🔥 Firebase Setup (First Time)

### Firestore

```bash
# Deploy security rules and indexes
firebase deploy --only firestore
```

### Storage

```bash
firebase deploy --only storage
```

### BigQuery — Seed Demo Data

The app uses mock data by default. To set up real BigQuery tables:

```bash
# Create dataset
bq mk --dataset --location=asia-south1 YOUR_PROJECT:peoples_priorities

# Upload seed data (CSVs provided below)
bq load --source_format=CSV peoples_priorities.demographics seed-data/demographics.csv
bq load --source_format=CSV peoples_priorities.infrastructure seed-data/infrastructure.csv
bq load --source_format=CSV peoples_priorities.ldp_proposals seed-data/ldp_proposals.csv
```

See `seed-data/` directory for sample CSVs (ward-level mock data for demo).

---

## 🚢 Deployment

### Build React apps

```bash
cd citizen-app && npm run build && cd ..
cd dashboard-app && npm run build && cd ..
```

### Deploy everything

```bash
firebase deploy
```

This deploys:
- Citizen app → Firebase Hosting (citizen target)
- Dashboard app → Firebase Hosting (dashboard target)
- Cloud Functions → Firebase Functions
- Firestore rules + Storage rules

---

## 🐙 Git & GitHub Instructions

### Initialize git (if not already done)

```bash
cd peoples-priorities
git init
git add .
git commit -m "feat: initial commit — People's Priorities AI platform"
```

### Push to GitHub

1. Create a new repository on https://github.com/new
   - Name: `peoples-priorities`
   - Visibility: Public (required for hackathon submission)
   - Do NOT initialize with README (you already have one)

2. Connect and push:

```bash
git remote add origin https://github.com/YOUR_USERNAME/peoples-priorities.git
git branch -M main
git push -u origin main
```

### Ongoing workflow

```bash
# Make changes, then:
git add .
git commit -m "feat: your change description"
git push
```

---

## 🔑 Required API Keys

| Key | Where to get it |
|---|---|
| `VITE_FIREBASE_API_KEY` + others | Firebase Console → Project Settings → Web App |
| `GEMINI_API_KEY` | https://aistudio.google.com/app/apikey |
| `VITE_MAPS_API_KEY` | Google Cloud Console → APIs & Services → Credentials |
| GCP Speech-to-Text | Enabled automatically via GCP project (uses ADC) |
| GCP Translation | Enabled automatically via GCP project (uses ADC) |

---

## 📋 MVP Demo Flow

1. Open citizen app → fill out a development request in Hindi or English
2. Optionally record a voice note
3. Submit → get tracking ID
4. Open dashboard → see the submission appear as a cluster (may take ~30s for AI processing)
5. Click cluster → see AI-generated category, urgency, explanation
6. Try Weight Tuner → adjust sliders → see how ranking would change
7. Change cluster status → citizen can see update via tracking ID

---

## 🗺️ Architecture

```
Citizen (Web Form) → Cloud Functions → Gemini API (classify + embed)
                                     → Speech-to-Text (voice)
                                     → Translation API (multilingual)
                                     → Firestore (store cluster)
                                     → BigQuery (demographic context)
                                     ↓
                              Ranking Engine
                                     ↓
                         MP Dashboard (React + Maps)
```

---

## Hackathon Submission Checklist

- [x] Full pipeline: citizen form → AI processing → ranked dashboard
- [x] Gemini integration (classification, summarization, embeddings)
- [x] Multilingual support (any Indian language via Translation API)
- [x] Voice submissions (Speech-to-Text)
- [x] Explainable rankings (every rank shows evidence)
- [x] Interactive map (Google Maps)
- [x] Firestore real-time dashboard
- [x] Configurable weight tuner
- [x] Citizen status tracking
- [x] Firebase Auth for dashboard

---

## Team

Built for GDG Hackathon 2026 — Track 1: Code for Communities.

---

*For questions, issues, or feature requests — open a GitHub issue.*
