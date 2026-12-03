import type { Pool, PoolClient } from 'pg';
import type {
  CareerIntelligencePlan,
  CareerProgressState,
} from '../src/types/careerIntelligence.js';
import type { ReadinessEvaluationResult } from '../src/types/readiness.js';
import type { StudentProfile } from '../src/types/studentProfile.js';
import { getDbPool } from './db.js';
import type { AccountStatePutPayload } from './schemas.js';

const MAX_PERSISTED_PLANS = 6;

export interface PersistedAccountState {
  profile: StudentProfile | null;
  activeCareerId: string | null;
  plans: CareerIntelligencePlan[];
  progressByCareerId: Record<string, CareerProgressState>;
  readinessByCareerId: Record<string, ReadinessEvaluationResult>;
  updatedAt: string | null;
}

const EMPTY_ACCOUNT_STATE: PersistedAccountState = {
  profile: null,
  activeCareerId: null,
  plans: [],
  progressByCareerId: {},
  readinessByCareerId: {},
  updatedAt: null,
};

function requirePool(): Pool {
  const pool = getDbPool();
  if (!pool) {
    throw new Error('Database pool unavailable.');
  }
  return pool;
}

export async function loadAccountState(
  userId: string,
): Promise<PersistedAccountState> {
  const pool = requirePool();

  const [profileRes, plansRes, progressRes, readinessRes] = await Promise.all([
    pool.query<{
      profile_json: StudentProfile;
      active_career_id: string | null;
      updated_at: Date | string;
    }>(
      `SELECT profile_json, active_career_id, updated_at
       FROM careeros_user_profiles
       WHERE user_id = $1`,
      [userId],
    ),
    pool.query<{ plan_json: CareerIntelligencePlan }>(
      `SELECT plan_json
       FROM careeros_user_plans
       WHERE user_id = $1
       ORDER BY updated_at DESC
       LIMIT ${MAX_PERSISTED_PLANS}`,
      [userId],
    ),
    pool.query<{
      career_id: string;
      completed_milestone_ids: string[];
      resource_statuses: CareerProgressState['resourceStatuses'];
    }>(
      `SELECT career_id, completed_milestone_ids, resource_statuses
       FROM careeros_user_progress
       WHERE user_id = $1`,
      [userId],
    ),
    pool.query<{
      career_id: string;
      result_json: ReadinessEvaluationResult;
    }>(
      `SELECT career_id, result_json
       FROM careeros_readiness_assessments
       WHERE user_id = $1`,
      [userId],
    ),
  ]);

  const profileRow = profileRes.rows[0];
  const progressByCareerId: Record<string, CareerProgressState> = {};
  for (const row of progressRes.rows) {
    progressByCareerId[row.career_id] = {
      completedMilestoneIds: Array.isArray(row.completed_milestone_ids)
        ? row.completed_milestone_ids
        : [],
      resourceStatuses:
        row.resource_statuses && typeof row.resource_statuses === 'object'
          ? row.resource_statuses
          : {},
    };
  }

  const readinessByCareerId: Record<string, ReadinessEvaluationResult> = {};
  for (const row of readinessRes.rows) {
    if (row.result_json) {
      readinessByCareerId[row.career_id] = row.result_json;
    }
  }

  return {
    profile: profileRow?.profile_json ?? null,
    activeCareerId: profileRow?.active_career_id ?? null,
    plans: plansRes.rows.map((r) => r.plan_json),
    progressByCareerId,
    readinessByCareerId,
    updatedAt: profileRow?.updated_at
      ? new Date(profileRow.updated_at).toISOString()
      : null,
  };
}

async function clearUserAccountData(client: PoolClient, userId: string): Promise<void> {
  await client.query(`DELETE FROM careeros_readiness_assessments WHERE user_id = $1`, [userId]);
  await client.query(`DELETE FROM careeros_user_progress WHERE user_id = $1`, [userId]);
  await client.query(`DELETE FROM careeros_user_plans WHERE user_id = $1`, [userId]);
  await client.query(`DELETE FROM careeros_user_profiles WHERE user_id = $1`, [userId]);
}

async function upsertProfileOrCareer(
  client: PoolClient,
  userId: string,
  payload: AccountStatePutPayload,
): Promise<void> {
  if (payload.profile) {
    const normalizedProfile: StudentProfile = { ...payload.profile, mode: 'personal' };
    await client.query(
      `INSERT INTO careeros_user_profiles (user_id, profile_json, active_career_id, updated_at)
       VALUES ($1, $2::jsonb, $3, NOW())
       ON CONFLICT (user_id) DO UPDATE SET
         profile_json = EXCLUDED.profile_json,
         active_career_id = COALESCE(EXCLUDED.active_career_id, careeros_user_profiles.active_career_id),
         updated_at = NOW()`,
      [userId, JSON.stringify(normalizedProfile), payload.activeCareerId ?? null],
    );
    return;
  }

  if (payload.activeCareerId !== undefined) {
    await client.query(
      `UPDATE careeros_user_profiles
       SET active_career_id = $2, updated_at = NOW()
       WHERE user_id = $1`,
      [userId, payload.activeCareerId],
    );
  }
}

async function upsertPlans(
  client: PoolClient,
  userId: string,
  plans: CareerIntelligencePlan[] | undefined,
): Promise<void> {
  if (!plans || plans.length === 0) return;
  for (const plan of plans) {
    await client.query(
      `INSERT INTO careeros_user_plans (
         user_id, profile_fingerprint, career_id, plan_json, updated_at
       )
       VALUES ($1, $2, $3, $4::jsonb, NOW())
       ON CONFLICT (user_id, profile_fingerprint, career_id) DO UPDATE SET
         plan_json = EXCLUDED.plan_json,
         updated_at = NOW()`,
      [userId, plan.profileFingerprint, plan.selectedCareerId, JSON.stringify(plan)],
    );
  }
}

async function upsertProgressEntries(
  client: PoolClient,
  userId: string,
  progressByCareerId: Record<string, CareerProgressState> | undefined,
): Promise<void> {
  if (!progressByCareerId) return;
  for (const [careerId, entry] of Object.entries(progressByCareerId)) {
    await client.query(
      `INSERT INTO careeros_user_progress (
         user_id, career_id, completed_milestone_ids, resource_statuses, updated_at
       )
       VALUES ($1, $2, $3::jsonb, $4::jsonb, NOW())
       ON CONFLICT (user_id, career_id) DO UPDATE SET
         completed_milestone_ids = EXCLUDED.completed_milestone_ids,
         resource_statuses = EXCLUDED.resource_statuses,
         updated_at = NOW()`,
      [
        userId,
        careerId,
        JSON.stringify(entry.completedMilestoneIds),
        JSON.stringify(entry.resourceStatuses),
      ],
    );
  }
}

async function upsertReadinessEntries(
  client: PoolClient,
  userId: string,
  readinessByCareerId: Record<string, ReadinessEvaluationResult> | undefined,
): Promise<void> {
  if (!readinessByCareerId) return;
  for (const [careerId, result] of Object.entries(readinessByCareerId)) {
    await client.query(
      `INSERT INTO careeros_readiness_assessments (
         user_id, career_id, result_json, updated_at
       )
       VALUES ($1, $2, $3::jsonb, NOW())
       ON CONFLICT (user_id, career_id) DO UPDATE SET
         result_json = EXCLUDED.result_json,
         updated_at = NOW()`,
      [userId, careerId, JSON.stringify(result)],
    );
  }
}

export async function saveAccountState(
  userId: string,
  payload: AccountStatePutPayload,
): Promise<PersistedAccountState> {
  const pool = requirePool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    if (payload.clearProfile) {
      await clearUserAccountData(client, userId);
      await client.query('COMMIT');
      return { ...EMPTY_ACCOUNT_STATE };
    }

    await upsertProfileOrCareer(client, userId, payload);
    await upsertPlans(client, userId, payload.plans);
    await upsertProgressEntries(client, userId, payload.progressByCareerId);
    await upsertReadinessEntries(client, userId, payload.readinessByCareerId);

    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }

  return loadAccountState(userId);
}
