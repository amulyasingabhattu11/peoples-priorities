/**
 * bigqueryService.js
 * Wrapper for BigQuery queries: demographics, infrastructure, LDP proposals.
 * Falls back to mock data when BigQuery is unavailable (local dev / demo).
 */

const { BigQuery } = require("@google-cloud/bigquery");
const bq = new BigQuery({ projectId: process.env.GOOGLE_CLOUD_PROJECT });

const DATASET = process.env.BIGQUERY_DATASET || "peoples_priorities";

// ─── Mock data for demo / offline mode ────────────────────────────────────────
const MOCK_DEMOGRAPHICS = {
  ward_001: { population: 12400, literacy_rate: 0.68, school_enrollment_ratio: 0.72 },
  ward_002: { population: 8700,  literacy_rate: 0.74, school_enrollment_ratio: 0.81 },
  ward_003: { population: 15200, literacy_rate: 0.61, school_enrollment_ratio: 0.65 },
  ward_004: { population: 6300,  literacy_rate: 0.79, school_enrollment_ratio: 0.88 },
  ward_005: { population: 9800,  literacy_rate: 0.71, school_enrollment_ratio: 0.76 },
  ward_006: { population: 11100, literacy_rate: 0.65, school_enrollment_ratio: 0.69 },
  ward_007: { population: 4200,  literacy_rate: 0.58, school_enrollment_ratio: 0.60 },
  default:  { population: 8000,  literacy_rate: 0.68, school_enrollment_ratio: 0.72 }
};

const MOCK_INFRASTRUCTURE = {
  ward_001: { nearest_facility_km: 3.2,  facility_count: 2, road_connectivity_score: 0.75 },
  ward_002: { nearest_facility_km: 1.8,  facility_count: 4, road_connectivity_score: 0.88 },
  ward_003: { nearest_facility_km: 8.5,  facility_count: 1, road_connectivity_score: 0.52 },
  ward_004: { nearest_facility_km: 2.1,  facility_count: 3, road_connectivity_score: 0.82 },
  ward_005: { nearest_facility_km: 5.4,  facility_count: 2, road_connectivity_score: 0.67 },
  ward_006: { nearest_facility_km: 11.2, facility_count: 1, road_connectivity_score: 0.44 },
  ward_007: { nearest_facility_km: 14.0, facility_count: 0, road_connectivity_score: 0.38 },
  default:  { nearest_facility_km: 6.0,  facility_count: 1, road_connectivity_score: 0.60 }
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function wardIdFromName(wardName) {
  if (!wardName) return "default";
  const match = wardName.match(/(\d+)/);
  if (match) return `ward_${match[1].padStart(3, "0")}`;
  return "default";
}

// ─── Exported functions ───────────────────────────────────────────────────────

/**
 * Get demographic data for a ward.
 */
async function getDemographics(wardId) {
  try {
    const query = `
      SELECT population, literacy_rate, school_enrollment_ratio
      FROM \`${DATASET}.demographics\`
      WHERE ward_id = @wardId
      LIMIT 1`;
    const [rows] = await bq.query({ query, params: { wardId } });
    if (rows.length > 0) return rows[0];
  } catch (err) {
    console.warn("BigQuery demographics unavailable, using mock:", err.message);
  }
  return MOCK_DEMOGRAPHICS[wardId] || MOCK_DEMOGRAPHICS.default;
}

/**
 * Get infrastructure data for a ward + category.
 */
async function getInfrastructure(wardId, category) {
  try {
    const query = `
      SELECT nearest_facility_km, facility_count, road_connectivity_score
      FROM \`${DATASET}.infrastructure\`
      WHERE ward_id = @wardId AND category = @category
      LIMIT 1`;
    const [rows] = await bq.query({ query, params: { wardId, category } });
    if (rows.length > 0) return rows[0];
  } catch (err) {
    console.warn("BigQuery infrastructure unavailable, using mock:", err.message);
  }
  return MOCK_INFRASTRUCTURE[wardId] || MOCK_INFRASTRUCTURE.default;
}

/**
 * Check if an LDP proposal exists for ward + category.
 */
async function getLdpProposal(wardId, category) {
  try {
    const query = `
      SELECT proposal_id, title, estimated_cost_lakhs, status
      FROM \`${DATASET}.ldp_proposals\`
      WHERE ward_id = @wardId AND category = @category
      LIMIT 1`;
    const [rows] = await bq.query({ query, params: { wardId, category } });
    if (rows.length > 0) return rows[0];
  } catch (err) {
    console.warn("BigQuery LDP unavailable:", err.message);
  }
  return null;
}

module.exports = {
  getDemographics,
  getInfrastructure,
  getLdpProposal,
  wardIdFromName
};
