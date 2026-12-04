import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  evaluationModelOutput,
  fixtureProfile,
  fixtureTimestamp,
  generateReadinessPayload,
  groqResponse,
  persistedPlan,
  quizModelOutput,
} from '../fixtures/serverFixtures.js';

const storage = vi.hoisted(() => ({
  query: vi.fn(),
  transactionQuery: vi.fn(),
  release: vi.fn(),
  connect: vi.fn(),
  getAvailability: vi.fn(),
  getSessionUser: vi.fn(),
}));

vi.mock('../../server/db.js', () => ({
  getDbPool: () => ({ query: storage.query, connect: storage.connect }),
}));

vi.mock('../../server/auth.js', () => ({
  ensureAuthAndAppSchema: async () => {},
  getAuthAvailability: storage.getAvailability,
  getAuthInstance: () => null,
  getAuthenticatedUserFromHeaders: storage.getSessionUser,
  resolveTrustedOrigins: () => ['https://careeros.test'],
}));

vi.mock('../../server/env.js', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../server/env.js')>(),
  loadLocalEnvFile: () => {},
}));

vi.mock('../../server/rateLimiter.js', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../server/rateLimiter.js')>(),
  consumeRateLimit: async () => ({ allowed: true, retryAfterSeconds: 0 }),
}));

const origin = 'https://careeros.test';
const path = origin + '/api/account/state';
const signedInUser = { id: 'user-a', name: 'Test Student', email: 'student-a@example.test' };

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv('VERCEL', '1');
  vi.stubEnv('BETTER_AUTH_URL', origin);
  storage.getAvailability.mockReset().mockReturnValue({
    configured: true, databaseConfigured: true, secretConfigured: true, missingReason: null,
  });
  storage.getSessionUser.mockReset().mockResolvedValue(signedInUser);
  storage.release.mockReset();
  storage.query.mockReset().mockResolvedValue({ rows: [] });
  storage.transactionQuery.mockReset().mockResolvedValue({ rows: [] });
  storage.connect.mockReset().mockResolvedValue({
    query: storage.transactionQuery, release: storage.release,
  });
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function write(body: unknown, headers: HeadersInit = {}): Request {
  return new Request(path, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Origin: origin, ...headers },
    body: JSON.stringify(body),
  });
}

describe('account entrypoint and repository with a fixture PostgreSQL adapter', () => {
  it('loads each record collection with the authenticated user ID in a query parameter', async () => {
    const { GET } = await import('../../api/account/state.js');
    storage.query
      .mockResolvedValueOnce({ rows: [{
        profile_json: fixtureProfile, active_career_id: 'data-analyst', updated_at: fixtureTimestamp,
      }] })
      .mockResolvedValueOnce({ rows: [{ plan_json: persistedPlan }] })
      .mockResolvedValueOnce({ rows: [{
        career_id: 'data-analyst',
        completed_milestone_ids: ['milestone-1'],
        resource_statuses: { 'python-course': 'in_progress' },
      }] })
      .mockResolvedValueOnce({ rows: [] });

    const response = await GET(new Request(path + '?userId=user-b'));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      user: signedInUser,
      state: {
        profile: fixtureProfile,
        activeCareerId: 'data-analyst',
        plans: [persistedPlan],
        progressByCareerId: { 'data-analyst': { completedMilestoneIds: ['milestone-1'] } },
        updatedAt: fixtureTimestamp,
      },
    });
    expect(storage.query).toHaveBeenCalledTimes(4);
    for (const [sql, params] of storage.query.mock.calls) {
      expect(sql).toMatch(/WHERE user_id = \$1/);
      expect(params).toEqual([signedInUser.id]);
      expect(sql).not.toContain('user-b');
    }
  });

  it('persists the profile and career progress in a scoped transaction, then returns refreshed state', async () => {
    const { PUT } = await import('../../api/account/state.js');
    storage.query.mockResolvedValueOnce({ rows: [{
      profile_json: fixtureProfile, active_career_id: 'data-analyst', updated_at: fixtureTimestamp,
    }] });
    const response = await PUT(write({
      profile: fixtureProfile,
      activeCareerId: 'data-analyst',
      plans: [persistedPlan],
      progressByCareerId: {
        'data-analyst': { completedMilestoneIds: ['milestone-1'], resourceStatuses: {} },
      },
    }));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      user: signedInUser, state: { profile: fixtureProfile, activeCareerId: 'data-analyst' },
    });
    expect(storage.transactionQuery.mock.calls[0]).toEqual(['BEGIN']);
    expect(storage.transactionQuery.mock.calls.at(-1)).toEqual(['COMMIT']);
    const inserts = storage.transactionQuery.mock.calls.slice(1, -1);
    expect(inserts).toHaveLength(3);
    for (const [sql, params] of inserts) {
      expect(sql).toMatch(/INSERT INTO careeros_/);
      expect(sql).toContain('$1');
      expect(params[0]).toBe(signedInUser.id);
    }
    expect(JSON.parse(inserts[0][1][1])).toEqual(fixtureProfile);
    expect(storage.release).toHaveBeenCalledOnce();
  });

  it('persists a selected career and its readiness report without overwriting the student profile', async () => {
    const { PUT } = await import('../../api/account/state.js');
    const career = generateReadinessPayload.career;
    const readiness = {
      ...evaluationModelOutput,
      schemaVersion: 1,
      careerId: career.id,
      careerTitle: career.title,
      source: 'groq',
      evaluatedAt: fixtureTimestamp,
      questionFeedback: evaluationModelOutput.questionFeedback.map((item, index) => ({
        ...item,
        prompt: quizModelOutput.questions[index].prompt,
        topic: quizModelOutput.questions[index].topic,
        selectedOption: quizModelOutput.questions[index].options[0],
      })),
      discoveryPlatforms: [],
    };
    storage.query.mockImplementation(async (sql: string) => ({
      rows: sql.includes('readiness_assessments')
        ? [{ career_id: career.id, result_json: readiness }]
        : [],
    }));

    const response = await PUT(write({
      activeCareerId: career.id,
      readinessByCareerId: { [career.id]: readiness },
    }));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      state: { readinessByCareerId: { [career.id]: readiness } },
    });
    const changes = storage.transactionQuery.mock.calls.slice(1, -1);
    expect(changes).toHaveLength(2);
    expect(changes[0][0]).toMatch(/UPDATE careeros_user_profiles/);
    expect(changes[0][1]).toEqual([signedInUser.id, career.id]);
    expect(changes[1][0]).toMatch(/INSERT INTO careeros_readiness_assessments/);
    expect(changes[1][1].slice(0, 2)).toEqual([signedInUser.id, career.id]);
    expect(JSON.parse(changes[1][1][2])).toEqual(readiness);
  });

  it('round-trips a 180-character readiness career title through Registered account sync', async () => {
    vi.stubEnv('AI_PROVIDER', 'groq');
    vi.stubEnv('GROQ_API_KEY', 'groq-fixture');
    vi.stubEnv('GEMINI_API_KEY', '');
    const { POST } = await import('../../api/career/readiness.js');
    const { GET, PUT } = await import('../../api/account/state.js');
    const { generateCareerReadinessQuiz, evaluateCareerReadinessAnswers } = await import('../../src/services/readinessClient');
    const { fetchAuthenticatedAccountState, hydrateAccountStores } = await import('../../src/services/accountSync');
    const { setActiveRegisteredUser } = await import('../../src/storage/accountScope');
    const { clearAccountReadinessCache, loadReadinessResult } = await import('../../src/storage/readinessStorage');
    setActiveRegisteredUser(signedInUser);

    const provider = vi.fn().mockResolvedValueOnce(groqResponse(quizModelOutput))
      .mockResolvedValueOnce(groqResponse(evaluationModelOutput));
    let syncResponse: Promise<Response> | undefined;
    vi.stubGlobal('fetch', (input: string, init: RequestInit) => {
      if (input === '/api/career/readiness') return POST(new Request(origin + input, init));
      if (input === '/api/account/state') {
        if (init.method === 'PUT') {
          syncResponse = PUT(write(JSON.parse(String(init.body))));
          return syncResponse;
        }
        return GET(new Request(path, init));
      }
      if (new URL(input).hostname === 'api.groq.com') return provider();
      throw new Error('Unexpected request in Registered readiness fixture.');
    });

    const career = { ...generateReadinessPayload.career, title: 'Research Engineer '.repeat(10).trim() + 's' };
    expect(career.title).toHaveLength(180);
    const options = { mode: 'personal' as const, profile: fixtureProfile, career, completedMilestoneTitles: [] };
    const quiz = await generateCareerReadinessQuiz(options);
    expect(quiz.careerTitle).toBe(career.title);
    const result = await evaluateCareerReadinessAnswers({
      ...options, quiz, answers: quiz.questions.map(({ id }) => ({ questionId: id, selectedIndex: 0 })),
    });

    expect((await syncResponse)?.status).toBe(200);
    const insert = storage.transactionQuery.mock.calls.find(([sql]) => sql.includes('INSERT INTO careeros_readiness_assessments'));
    expect(insert?.[1].slice(0, 2)).toEqual([signedInUser.id, career.id]);
    const persistedResult = JSON.parse(insert?.[1][2]);
    expect(persistedResult).toEqual(result);
    expect(persistedResult.careerTitle).toBe(career.title);
    storage.query.mockImplementation(async (sql: string, [userId]: string[]) => ({
      rows: sql.includes('readiness_assessments') && userId === signedInUser.id
        ? [{ career_id: career.id, result_json: persistedResult }]
        : [],
    }));

    clearAccountReadinessCache(signedInUser.id);
    expect(loadReadinessResult('personal', fixtureProfile.id, career.id)).toBeNull();
    const account = await fetchAuthenticatedAccountState();
    expect(account?.user).toEqual(signedInUser);
    if (!account) throw new Error('Registered account state is missing.');
    hydrateAccountStores(account.user.id, account.state);
    expect(loadReadinessResult('personal', fixtureProfile.id, career.id)).toEqual(result);
  });

  it('denies unauthenticated reads and writes without contacting the database', async () => {
    const { GET, PUT } = await import('../../api/account/state.js');
    storage.getSessionUser.mockResolvedValue(null);
    for (const response of [await GET(new Request(path)), await PUT(write({ profile: fixtureProfile }))]) {
      expect(response.status).toBe(401);
      expect(await response.json()).toMatchObject({ code: 'UNAUTHORIZED' });
    }
    expect(storage.query).not.toHaveBeenCalled();
    expect(storage.connect).not.toHaveBeenCalled();
  });

  it('blocks an untrusted mutation origin and leaves account state untouched', async () => {
    const { PUT } = await import('../../api/account/state.js');
    const response = await PUT(write({ profile: fixtureProfile }, { Origin: 'https://other.test' }));
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ code: 'INVALID_ORIGIN' });
    expect(storage.connect).not.toHaveBeenCalled();
  });

  it('denies a cross-site browser mutation without an Origin header', async () => {
    const { PUT } = await import('../../api/account/state.js');
    const response = await PUT(new Request(path, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'Sec-Fetch-Site': 'cross-site' },
      body: JSON.stringify({ profile: fixtureProfile }),
    }));
    expect(response.status).toBe(403);
    expect(storage.getSessionUser).not.toHaveBeenCalled();
    expect(storage.connect).not.toHaveBeenCalled();
  });

  it('clears only the authenticated user’s records and does not reread the database', async () => {
    const { PUT } = await import('../../api/account/state.js');
    const response = await PUT(write({ clearProfile: true }));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      state: { profile: null, activeCareerId: null, plans: [], progressByCareerId: {} },
    });
    const filters = storage.transactionQuery.mock.calls.slice(1, -1);
    expect(filters).toHaveLength(4);
    for (const [sql, parameters] of filters) {
      expect(sql).toMatch(/DELETE FROM careeros_\w+ WHERE user_id = \$1/);
      expect(parameters).toEqual([signedInUser.id]);
    }
    expect(storage.query).not.toHaveBeenCalled();
  });

  it('rejects invalid and oversized account state patches before persistence', async () => {
    const { PUT } = await import('../../api/account/state.js');
    const invalid = await PUT(write({ profile: {} }));
    expect(invalid.status).toBe(400);
    expect(await invalid.json()).toMatchObject({ code: 'INVALID_ACCOUNT_PAYLOAD' });
    const tooLarge = await PUT(write({ padding: 'a'.repeat(262_200) }));
    expect(tooLarge.status).toBe(413);
    expect(await tooLarge.json()).toMatchObject({ code: 'PAYLOAD_TOO_LARGE' });
    expect(storage.connect).not.toHaveBeenCalled();
  });

  it('returns a generic account read error when the database rejects a query', async () => {
    const { GET } = await import('../../api/account/state.js');
    const sensitiveDetail = 'fixture-internal-database-connection-detail';
    storage.query.mockRejectedValue(new Error(sensitiveDetail));
    const response = await GET(new Request(path));
    expect(response.status).toBe(503);
    const body = await response.text();
    expect(JSON.parse(body)).toMatchObject({ code: 'ACCOUNT_LOAD_FAILED' });
    expect(body).not.toContain(sensitiveDetail);
    expect(vi.mocked(console.error).mock.calls.flat()).not.toContain(sensitiveDetail);
  });

  it('rolls back and releases the client if an account write fails', async () => {
    const { PUT } = await import('../../api/account/state.js');
    storage.transactionQuery
      .mockResolvedValueOnce({ rows: [] })
      .mockRejectedValueOnce(new Error('Fixture transaction failure'));
    const response = await PUT(write({ profile: fixtureProfile }));
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ code: 'ACCOUNT_SAVE_FAILED' });
    expect(storage.transactionQuery).toHaveBeenCalledWith('ROLLBACK');
    expect(storage.transactionQuery).not.toHaveBeenCalledWith('COMMIT');
    expect(storage.release).toHaveBeenCalledOnce();
    expect(storage.query).not.toHaveBeenCalled();
  });

  it('reports unavailable registration when the database is not configured', async () => {
    const { GET } = await import('../../api/account/state.js');
    storage.getAvailability.mockReturnValue({ configured: false, databaseConfigured: false });
    const response = await GET(new Request(path));
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ code: 'DATABASE_NOT_CONFIGURED' });
    expect(storage.query).not.toHaveBeenCalled();
  });

  it('rejects account state writes whose expectedUserId differs from the signed-in session cookie', async () => {
    const { PUT } = await import('../../api/account/state.js');
    const response = await PUT(write({
      expectedUserId: 'different-user-id',
      profile: fixtureProfile,
    }));
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ code: 'ACCOUNT_SESSION_MISMATCH' });
    expect(storage.connect).not.toHaveBeenCalled();
  });
});
