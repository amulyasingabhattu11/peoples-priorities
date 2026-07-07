# People's Priorities — Detailed Specifications

## Table of Contents
1. [Project Overview](#1-project-overview)
2. [User Roles](#2-user-roles)
3. [Feature Specifications](#3-feature-specifications)
4. [Data Models](#4-data-models)
5. [API Design](#5-api-design)
6. [AI / Gemini Integration](#6-ai--gemini-integration)
7. [Tech Stack](#7-tech-stack)
8. [Project Structure](#8-project-structure)
9. [Environment Variables](#9-environment-variables)
10. [Non-Functional Requirements](#10-non-functional-requirements)
11. [MVP Scope](#11-mvp-scope)

---

## 1. Project Overview

**People's Priorities** is a multilingual, multi-channel AI platform designed to help MP (Member of Parliament) offices consolidate citizen development requests, rank them against real demographic and infrastructure data, and produce explainable, data-backed priority lists for local development planning.

### Core Value Proposition
- Citizens: Easy submission via web, voice, WhatsApp/SMS — no app required, no English needed.
- MP Office: One dashboard showing ranked, explainable, actionable priority list instead of scattered notes and letters.
- Data Integrity: Every ranking is justified with evidence — citizen count, demographics, infrastructure gap — not just vote count.

---

## 2. User Roles

| Role | Description | Access |
|---|---|---|
| **Citizen** | Submits development requests, checks status | Public web form, WhatsApp bot |
| **MP Staff** | Reviews dashboard, marks project status, exports | Authenticated dashboard |
| **Admin** | Manages taxonomy, adjusts weights, manages users | Admin panel (future) |

---

## 3. Feature Specifications

### 3.1 Citizen Intake — Web Form

**Page: `/submit`**

Fields:
- `name` (optional) — text
- `phone` (optional, for status tracking) — text
- `ward_village` — text / dropdown (auto-suggested)
- `category` — dropdown (pre-seeded from taxonomy; AI overrides on processing)
- `description` — textarea (free text, any language)
- `voice_note` — audio recorder (browser mic, MP3/WAV upload)
- `photo` — image upload (JPEG/PNG, max 5MB)
- `location` — optional GPS capture via browser geolocation API
- `consent_checkbox` — required, links to privacy policy

On submit:
1. Generate a unique `tracking_id` (UUID).
2. Upload audio/photo to Firebase Storage.
3. Write a `submission` document to Firestore with status `pending_processing`.
4. Trigger Cloud Function `processSubmission`.
5. Show citizen their `tracking_id` with a copy button and status link.

---

### 3.2 Citizen Status Check

**Page: `/status`**

- Input: tracking ID
- Shows: category, ward, current project status (Received / Under Review / Approved / In Progress / Completed), last updated date
- No PII shown publicly — only the submitter's own tracking ID reveals their submission details

---

### 3.3 AI Understanding Layer (Cloud Function: `processSubmission`)

Triggered on every new Firestore submission document. Steps:

1. **Speech-to-Text** (if voice note present): Call Google Cloud Speech-to-Text API → append transcript to description.
2. **Translation** (if non-English detected): Call Cloud Translation API → store translated text alongside original.
3. **Gemini Theme Classification**: Send translated description to Gemini with a structured prompt → returns `category`, `sub_tags[]`, `urgency_score` (1–5), `extracted_location`.
4. **Semantic Deduplication**: Fetch recent clusters from Firestore, generate embedding via Gemini embedding model, cosine-similarity check → if similarity > 0.82 threshold, add to existing cluster; else create new cluster.
5. **Geo-tagging**: Resolve `extracted_location` + GPS coords → ward/village name via reverse geocoding (Maps API).
6. **Summarization**: If cluster size crosses 5/10/25 citizen threshold, regenerate cluster summary via Gemini.
7. Update Firestore `submission` doc: status → `processed`, cluster_id linked.
8. Update Firestore `cluster` doc: increment citizen_count, recompute urgency.

---

### 3.4 Data Fusion Layer (Cloud Function: `enrichCluster`)

Triggered when a cluster is created or updated. Steps:

1. Look up `ward_id` in BigQuery `demographics` table → attach `population`, `literacy_rate`, `school_enrollment_ratio`.
2. Look up `ward_id` in BigQuery `infrastructure` table → attach nearest school distance, PHC count, road connectivity score.
3. Look up open `ldp_proposals` for same ward+category → flag if a competing or complementary proposal exists.
4. Write enriched data back to Firestore `cluster` doc under `context` field.

---

### 3.5 Ranking Engine (Cloud Function: `recomputeRankings`)

Runs on a schedule (every 6 hours) or triggered manually from dashboard.

**Scoring Formula:**

```
score = (w1 × normalized_citizen_count)
      + (w2 × urgency_score / 5)
      + (w3 × normalized_population_served)
      + (w4 × infrastructure_gap_score)
      + (w5 × cost_impact_ratio)         // optional, defaults to 0 if no data
      + (w6 × ldp_alignment_bonus)        // 0 or 1
```

**Default weights (configurable in Firestore `config/weights`):**
- w1 = 0.30 (citizen demand signal)
- w2 = 0.25 (urgency)
- w3 = 0.20 (population reach)
- w4 = 0.15 (infrastructure gap)
- w5 = 0.05 (cost-impact)
- w6 = 0.05 (LDP alignment)

All input signals are normalized 0–1 before applying weights.

Output: Write `rank`, `score`, `score_breakdown` back to each cluster doc.

**Explanation string template:**
> "This request affects an estimated {population_served} residents across {ward_count} ward(s). The nearest {category_facility} is {gap_distance}km away. {citizen_count} submissions referenced this issue. Urgency score: {urgency}/5."

---

### 3.6 MP Office Dashboard

**Route: `/dashboard`** — requires Firebase Auth (email/password or Google SSO)

#### Views:
1. **Priority List** — ranked table with columns: Rank, Category, Ward, Citizen Count, Urgency, Score, Status, Actions
2. **Map View** — Google Maps heatmap of demand clusters, color-coded by category
3. **Cluster Detail** — drill-down: raw submissions list, transcripts, photos, explanation text, demographics panel
4. **Weight Tuner** — sliders for w1–w6, live re-rank preview
5. **Export** — PDF or CSV download of current ranked list

#### Status Management:
MP staff can set per-cluster status: `received → under_review → approved → in_progress → completed`

Status change triggers a Firestore write that citizens can query via tracking ID.

---

### 3.7 Citizen Feedback Loop

- Citizens can visit `/status?id=<tracking_id>` to see current project status.
- Optional: if phone number was provided, send SMS notification on status change (via Firebase + SMS gateway).

---

## 4. Data Models

### 4.1 Firestore Collection: `submissions`

```json
{
  "id": "uuid-v4",
  "tracking_id": "PP-2024-XXXXX",
  "name": "Ramesh Kumar",              // optional
  "phone": "+91XXXXXXXXXX",            // optional, encrypted
  "ward_village": "Ward 7, Nagpur",
  "category": "water",                 // AI-assigned
  "sub_tags": ["hand_pump", "repair"],
  "description_original": "हमारे वार्ड में हैंडपंप टूटा हुआ है...",
  "description_translated": "The hand pump in our ward is broken...",
  "voice_note_url": "gs://bucket/audio/uuid.mp3",
  "photo_url": "gs://bucket/photos/uuid.jpg",
  "location": { "lat": 21.14, "lng": 79.08, "ward": "Ward 7" },
  "urgency_score": 4,
  "cluster_id": "cluster-uuid",
  "status": "processed",
  "created_at": "2024-07-01T10:00:00Z",
  "processed_at": "2024-07-01T10:00:45Z",
  "consent_given": true
}
```

### 4.2 Firestore Collection: `clusters`

```json
{
  "id": "cluster-uuid",
  "category": "water",
  "sub_tags": ["hand_pump", "repair"],
  "ward": "Ward 7",
  "ward_id": "ward_007",
  "citizen_count": 63,
  "urgency_score": 4.2,               // avg of member submissions
  "summary": "63 citizens report broken hand pumps in Ward 7...",
  "location_centroid": { "lat": 21.14, "lng": 79.08 },
  "context": {
    "population_served": 4200,
    "literacy_rate": 0.71,
    "nearest_facility_km": 14,
    "infrastructure_gap_score": 0.78,
    "ldp_proposal_exists": false
  },
  "score": 0.847,
  "score_breakdown": {
    "citizen_demand": 0.30,
    "urgency": 0.21,
    "population_reach": 0.18,
    "infra_gap": 0.12,
    "cost_impact": 0.03,
    "ldp_alignment": 0.00
  },
  "rank": 1,
  "explanation": "This request affects an estimated 4,200 residents...",
  "status": "under_review",
  "created_at": "2024-07-01T10:00:45Z",
  "updated_at": "2024-07-01T16:00:00Z"
}
```

### 4.3 BigQuery Table: `demographics`

| Column | Type | Description |
|---|---|---|
| ward_id | STRING | Unique ward identifier |
| ward_name | STRING | Human-readable name |
| population | INTEGER | Total population |
| literacy_rate | FLOAT | 0.0–1.0 |
| school_enrollment_ratio | FLOAT | Enrolled / school-age pop |
| source | STRING | Census2011 / NFHS-5 / Mock |

### 4.4 BigQuery Table: `infrastructure`

| Column | Type | Description |
|---|---|---|
| ward_id | STRING | Ward identifier |
| category | STRING | education / health / water / roads |
| nearest_facility_km | FLOAT | Distance to nearest facility |
| facility_count | INTEGER | Count in ward |
| road_connectivity_score | FLOAT | 0.0–1.0 |
| source | STRING | data.gov.in / Mock |

### 4.5 BigQuery Table: `ldp_proposals`

| Column | Type | Description |
|---|---|---|
| proposal_id | STRING | Unique ID |
| ward_id | STRING | Ward |
| category | STRING | Category |
| title | STRING | Proposal title |
| estimated_cost_lakhs | FLOAT | Cost in lakhs INR |
| status | STRING | proposed / approved / completed |

### 4.6 Firestore Collection: `config`

```json
// Document: weights
{
  "w1_citizen_demand": 0.30,
  "w2_urgency": 0.25,
  "w3_population_reach": 0.20,
  "w4_infra_gap": 0.15,
  "w5_cost_impact": 0.05,
  "w6_ldp_alignment": 0.05
}
```

---

## 5. API Design

All backend logic runs as Firebase Cloud Functions (HTTP-triggered or Firestore-triggered).

### 5.1 POST `/api/submit`
Submit a new citizen request.

**Request (multipart/form-data):**
```
name, phone, ward_village, category, description,
voice_note (file), photo (file), lat, lng, consent
```

**Response:**
```json
{ "tracking_id": "PP-2024-XXXXX", "status": "received" }
```

### 5.2 GET `/api/status/:tracking_id`
Get current status of a submission.

**Response:**
```json
{
  "tracking_id": "PP-2024-XXXXX",
  "category": "water",
  "ward": "Ward 7",
  "status": "under_review",
  "updated_at": "2024-07-02T12:00:00Z"
}
```

### 5.3 GET `/api/clusters`
Get ranked cluster list (dashboard use, authenticated).

**Query params:** `category`, `ward`, `urgency_min`, `status`, `limit`, `offset`

**Response:** Array of cluster objects with rank, score, explanation.

### 5.4 GET `/api/clusters/:cluster_id`
Cluster detail with all linked submissions.

### 5.5 POST `/api/rankings/recompute`
Manually trigger ranking recomputation (admin/MP staff only).

### 5.6 PATCH `/api/clusters/:cluster_id/status`
Update project status.

**Request:** `{ "status": "approved" }`

---

## 6. AI / Gemini Integration

### 6.1 Theme Classification Prompt

```
You are an AI assistant helping classify citizen development requests for an MP's office in India.

Given the following citizen submission, extract:
1. category: one of [education, health, roads, water, sanitation, employment, agriculture, electricity, housing, other]
2. sub_tags: array of 1–3 specific sub-issues (e.g. ["classroom_shortage", "teacher_vacancy"])
3. urgency_score: integer 1–5 (5 = safety-critical / immediate need)
4. extracted_location: village or ward name mentioned in text (null if not found)
5. summary_one_line: one sentence summary in English

Submission text: "{description}"

Respond ONLY with valid JSON matching this schema:
{"category": "", "sub_tags": [], "urgency_score": 0, "extracted_location": "", "summary_one_line": ""}
```

### 6.2 Cluster Summary Prompt

```
You are summarizing a group of {count} citizen submissions for an MP's office.
All submissions relate to the same issue in {ward}.

Individual summaries:
{summaries_list}

Write a 2–3 sentence plain-English summary that:
- States what the issue is
- How many people are affected
- Why it is urgent (if urgency_score >= 4)

Keep it factual. Do not make up statistics not provided.
```

### 6.3 Embedding Model
Use `text-embedding-004` via Vertex AI to generate 768-dim embeddings for deduplication.
Cosine similarity threshold: **0.82** — submissions above this are merged into the same cluster.

---

## 7. Tech Stack

| Layer | Technology | Notes |
|---|---|---|
| Frontend (Citizen) | React (Vite) | Mobile-first, low-bandwidth |
| Frontend (Dashboard) | React (Vite) | MP office, desktop-first |
| Backend | Firebase Cloud Functions (Node.js 20) | HTTP + Firestore triggers |
| Database (operational) | Firestore | Submissions, clusters, config |
| Database (analytics) | BigQuery | Demographics, infrastructure, LDP |
| Storage | Firebase Storage | Audio, photos |
| Auth | Firebase Auth | Google SSO + email/password |
| Generative AI | Gemini 1.5 Flash (via @google/generative-ai) | Classification, summarization |
| Embeddings | text-embedding-004 (Vertex AI) | Deduplication |
| Speech-to-Text | Google Cloud Speech-to-Text v2 | Voice submissions |
| Translation | Google Cloud Translation API v3 | Multilingual normalization |
| Maps | Google Maps JavaScript API | Dashboard heatmap |
| Hosting | Firebase Hosting | Both frontend apps |
| CI/CD | GitHub Actions (optional stretch) | Auto-deploy on push |

---

## 8. Project Structure

```
peoples-priorities/
├── README.md
├── specs.md
├── .gitignore
├── .env.example
│
├── citizen-app/                    # Citizen-facing web app (React/Vite)
│   ├── package.json
│   ├── vite.config.js
│   ├── index.html
│   └── src/
│       ├── main.jsx
│       ├── App.jsx
│       ├── firebase.js
│       ├── pages/
│       │   ├── SubmitPage.jsx      # Citizen intake form
│       │   └── StatusPage.jsx      # Tracking ID status check
│       └── components/
│           ├── AudioRecorder.jsx
│           ├── PhotoUpload.jsx
│           └── LocationCapture.jsx
│
├── dashboard-app/                  # MP Office Dashboard (React/Vite)
│   ├── package.json
│   ├── vite.config.js
│   ├── index.html
│   └── src/
│       ├── main.jsx
│       ├── App.jsx
│       ├── firebase.js
│       ├── pages/
│       │   ├── LoginPage.jsx
│       │   ├── PriorityListPage.jsx
│       │   ├── MapViewPage.jsx
│       │   ├── ClusterDetailPage.jsx
│       │   └── WeightTunerPage.jsx
│       └── components/
│           ├── RankTable.jsx
│           ├── HeatMap.jsx
│           ├── ClusterCard.jsx
│           ├── WeightSliders.jsx
│           └── ExportButton.jsx
│
└── functions/                      # Firebase Cloud Functions (Node.js)
    ├── package.json
    ├── index.js                    # Function exports entry point
    └── src/
        ├── submitHandler.js        # POST /api/submit
        ├── statusHandler.js        # GET /api/status/:id
        ├── clustersHandler.js      # GET /api/clusters
        ├── processSubmission.js    # Firestore trigger — AI pipeline
        ├── enrichCluster.js        # Data fusion with BigQuery
        ├── rankingEngine.js        # Scoring + ranking
        ├── geminiService.js        # Gemini API wrapper
        ├── speechService.js        # Speech-to-Text wrapper
        ├── translationService.js   # Translation API wrapper
        └── bigqueryService.js      # BigQuery wrapper
```

---

## 9. Environment Variables

```bash
# Firebase
FIREBASE_PROJECT_ID=your-project-id
FIREBASE_API_KEY=your-web-api-key
FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
FIREBASE_STORAGE_BUCKET=your-project.appspot.com
FIREBASE_MESSAGING_SENDER_ID=xxxx
FIREBASE_APP_ID=xxxx

# Google AI
GEMINI_API_KEY=your-gemini-api-key
GOOGLE_CLOUD_PROJECT=your-gcp-project-id

# Google Maps
VITE_MAPS_API_KEY=your-maps-api-key

# BigQuery
BIGQUERY_DATASET=peoples_priorities
BIGQUERY_LOCATION=asia-south1
```

---

## 10. Non-Functional Requirements

| Requirement | Detail |
|---|---|
| Multilingual | UI strings in English + Hindi; Gemini handles input in any Indian language |
| Low connectivity | Forms work on 2G; audio/photo upload is optional, not blocking |
| Explainability | Every ranked item has a human-readable explanation string |
| Data privacy | Phone numbers encrypted at rest; PII separated from cluster aggregates |
| Auditability | Original submission (audio/photo/text) always linked behind any cluster |
| Scalability | Firestore + Cloud Functions auto-scale; BigQuery handles constituency-scale analytics |
| Accessibility | WCAG 2.1 AA — keyboard nav, contrast ratios, screen reader labels |

---

## 11. MVP Scope

### Must Have (Hackathon Demo)
- [x] Web intake form (text + voice + photo)
- [x] Gemini theme classification + urgency scoring
- [x] Firestore-based cluster creation / dedup
- [x] Mock BigQuery demographic data (seeded CSV)
- [x] Ranking engine with explainable scores
- [x] Dashboard: ranked list + map view + cluster detail
- [x] Tracking ID status check page

### Stretch Goals
- [ ] WhatsApp bot integration (Twilio/360dialog)
- [ ] Earth Engine satellite overlay
- [ ] SMS notifications on status change
- [ ] PDF export from dashboard
- [ ] Multi-language UI (i18n)

---

*Document version: 1.0 — Generated 2026-07-06*
