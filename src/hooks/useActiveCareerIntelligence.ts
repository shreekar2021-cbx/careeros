import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getRegisteredProgressKey,
  syncRegisteredAccountPatch,
} from '../services/accountSync';
import { resolveCareerIntelligence } from '../services/careerIntelligenceClient';
import {
  getActiveRegisteredUser,
  subscribeActiveRegisteredUser,
} from '../storage/accountScope';
import {
  clearScopedCareerCache,
  clearScopedCareerProgress,
  computeClientProfileFingerprint,
  getSelectedCareerId,
  loadCareerProgress,
  setResourceStatus,
  subscribeCareerProgress,
  toggleMilestoneCompletion,
} from '../storage/careerIntelligenceStorage';
import {
  activatePersonalSession,
  loadActiveDashboardSession,
  subscribeProfileSession,
  type ActiveDashboardSession,
} from '../storage/profileStorage';
import type {
  CareerIntelligencePlan,
  CareerProgressState,
  ResourceProgressStatus,
} from '../types/careerIntelligence';

const EMPTY_PROGRESS: CareerProgressState = {
  completedMilestoneIds: [],
  resourceStatuses: {},
};

function getSessionOwnerKey(session: ActiveDashboardSession): string {
  return JSON.stringify([
    session.accessMode,
    session.accountUserId,
    session.profile?.id,
    session.profile && computeClientProfileFingerprint(session.profile),
  ]);
}

export function useActiveCareerIntelligence() {
  const [session, setSession] = useState<ActiveDashboardSession>(() =>
    loadActiveDashboardSession(),
  );
  const [plan, setPlan] = useState<CareerIntelligencePlan | null>(null);
  const [planOwnerKey, setPlanOwnerKey] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(session.profile));
  const [error, setError] = useState<string | null>(null);
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);
  const [progress, setProgress] = useState<CareerProgressState>(EMPTY_PROGRESS);

  const abortRef = useRef<AbortController | null>(null);
  const prevSessionKeyRef = useRef<string | null>(null);

  useEffect(() => {
    const updateSession = () => {
      const next = loadActiveDashboardSession();
      setSession((current) => {
        if (
          getSessionOwnerKey(current) === getSessionOwnerKey(next) &&
          current.accountUserName === next.accountUserName &&
          current.demoPersonaTitle === next.demoPersonaTitle &&
          current.hasPersonalProfile === next.hasPersonalProfile &&
          current.storageAvailable === next.storageAvailable &&
          current.profile?.updatedAt === next.profile?.updatedAt
        ) {
          return current;
        }
        return next;
      });
    };
    const unsubProfile = subscribeProfileSession(updateSession);
    const unsubAccount = subscribeActiveRegisteredUser(updateSession);
    return () => {
      unsubProfile();
      unsubAccount();
    };
  }, []);

  const loadForSession = useCallback(
    async (
      currentSession: ActiveDashboardSession,
      options?: {
        targetCareerId?: string;
        targetCareerTitle?: string;
        forceRefresh?: boolean;
        existingPlan?: CareerIntelligencePlan | null;
        clearStaleView?: boolean;
      },
    ) => {
      abortRef.current?.abort();
      const ownerKey = getSessionOwnerKey(currentSession);

      if (!currentSession.profile) {
        setPlan(null);
        setPlanOwnerKey(null);
        setLoading(false);
        setError(null);
        setFallbackNotice(null);
        setProgress(EMPTY_PROGRESS);
        return;
      }

      if (options?.clearStaleView) {
        setPlan(null);
        setPlanOwnerKey(null);
        setProgress(EMPTY_PROGRESS);
        setFallbackNotice(null);
      }

      const controller = new AbortController();
      abortRef.current = controller;

      setLoading(true);
      setError(null);

      try {
        const fingerprint = computeClientProfileFingerprint(currentSession.profile);
        const preferredId =
          options?.targetCareerId ??
          getSelectedCareerId(
            currentSession.mode,
            currentSession.profile.id,
            fingerprint,
          ) ??
          undefined;

        const existingRecs = options?.existingPlan?.recommendations;
        const matchedTitle =
          options?.targetCareerTitle ??
          existingRecs?.find((rec) => rec.id === preferredId)?.title;

        const result = await resolveCareerIntelligence(
          currentSession.mode,
          currentSession.profile,
          {
            targetCareerId: preferredId,
            targetCareerTitle: matchedTitle,
            existingRecommendations: existingRecs,
            forceRefresh: options?.forceRefresh,
            signal: controller.signal,
          },
        );

        const activeUserId = getActiveRegisteredUser()?.id ?? null;
        if (
          controller.signal.aborted ||
          (currentSession.mode === 'personal' && currentSession.accountUserId !== activeUserId)
        ) return;

        setPlan(result.plan);
        setPlanOwnerKey(result.plan ? ownerKey : null);
        setError(result.error);
        setFallbackNotice(result.fallbackNotice);
        if (result.plan) {
          setProgress(
            loadCareerProgress(
              currentSession.mode,
              currentSession.profile.id,
              result.plan.profileFingerprint,
              result.plan.selectedCareerId,
            ),
          );
          if (
            currentSession.accountUserId &&
            currentSession.accountUserId === getActiveRegisteredUser()?.id &&
            (!result.fromCache || options?.targetCareerId)
          ) {
            void syncRegisteredAccountPatch({
              profile: currentSession.profile,
              activeCareerId: result.plan.selectedCareerId,
              plans: [result.plan],
            });
          }
        } else {
          setProgress(EMPTY_PROGRESS);
        }
      } catch (err) {
        if (controller.signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) return;
        setError('Unable to load career guidance right now.');
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    // Subscriber notifications and Strict Mode can replace a session before its request starts.
    let replaced = false;
    queueMicrotask(() => {
      if (replaced) return;
      const currentKey = getSessionOwnerKey(session);
      const switchingOwners =
        prevSessionKeyRef.current !== null && prevSessionKeyRef.current !== currentKey;
      prevSessionKeyRef.current = currentKey;
      void loadForSession(session, { clearStaleView: switchingOwners });
    });
    return () => {
      replaced = true;
      abortRef.current?.abort();
    };
  }, [session, loadForSession]);

  useEffect(() => {
    return subscribeCareerProgress(() => {
      const currentKey = getSessionOwnerKey(session);
      if (session.profile && plan && planOwnerKey === currentKey) {
        setProgress(
          loadCareerProgress(
            session.mode,
            session.profile.id,
            plan.profileFingerprint,
            plan.selectedCareerId,
          ),
        );
      }
    });
  }, [session, plan, planOwnerKey]);

  const selectCareer = useCallback(
    (careerId: string) => {
      const currentKey = getSessionOwnerKey(session);
      if (!session.profile || !plan || planOwnerKey !== currentKey) return;
      if (careerId === plan.selectedCareerId) return;
      const target = plan.recommendations.find((rec) => rec.id === careerId);
      if (!target) return;

      void loadForSession(session, {
        targetCareerId: target.id,
        targetCareerTitle: target.title,
        existingPlan: plan,
      });
    },
    [loadForSession, plan, planOwnerKey, session],
  );

  const regenerate = useCallback(() => {
    if (!session.profile) return;
    const fingerprint = computeClientProfileFingerprint(session.profile);
    clearScopedCareerCache(session.mode, session.profile.id);
    if (plan) {
      clearScopedCareerProgress(
        session.mode,
        session.profile.id,
        fingerprint,
        plan.selectedCareerId,
      );
    }
    const activeCareer = plan?.recommendations.find(
      (rec) => rec.id === plan.selectedCareerId,
    );
    void loadForSession(session, {
      targetCareerId: activeCareer?.id,
      targetCareerTitle: activeCareer?.title,
      existingPlan: plan,
      forceRefresh: true,
    });
  }, [loadForSession, plan, session]);

  const handleToggleMilestone = useCallback(
    (milestoneId: string) => {
      const currentKey = getSessionOwnerKey(session);
      if (!session.profile || !plan || planOwnerKey !== currentKey) return;
      const fingerprint = computeClientProfileFingerprint(session.profile);
      if (plan.profileFingerprint !== fingerprint) return;

      const updated = toggleMilestoneCompletion(
        session.mode,
        session.profile.id,
        plan.profileFingerprint,
        plan.selectedCareerId,
        milestoneId,
      );
      setProgress(updated);
      if (session.accessMode === 'registered') {
        const key = getRegisteredProgressKey(
          plan.profileFingerprint,
          plan.selectedCareerId,
        );
        void syncRegisteredAccountPatch({
          progressByCareerId: { [key]: updated },
        });
      }
    },
    [plan, planOwnerKey, session],
  );

  const handleUpdateResourceStatus = useCallback(
    (resourceId: string, status: ResourceProgressStatus) => {
      const currentKey = getSessionOwnerKey(session);
      if (!session.profile || !plan || planOwnerKey !== currentKey) return;
      const fingerprint = computeClientProfileFingerprint(session.profile);
      if (plan.profileFingerprint !== fingerprint) return;

      const updated = setResourceStatus(
        session.mode,
        session.profile.id,
        plan.profileFingerprint,
        plan.selectedCareerId,
        resourceId,
        status,
      );
      setProgress(updated);
      if (session.accessMode === 'registered') {
        const key = getRegisteredProgressKey(
          plan.profileFingerprint,
          plan.selectedCareerId,
        );
        void syncRegisteredAccountPatch({
          progressByCareerId: { [key]: updated },
        });
      }
    },
    [plan, planOwnerKey, session],
  );

  const switchToPersonal = useCallback(() => {
    activatePersonalSession();
    setSession(loadActiveDashboardSession());
  }, []);

  const currentKey = getSessionOwnerKey(session);
  const safePlan = planOwnerKey === currentKey ? plan : null;

  return {
    session,
    plan: safePlan,
    activeCareer:
      safePlan?.recommendations.find((rec) => rec.id === safePlan.selectedCareerId) ??
      safePlan?.recommendations[0] ??
      null,
    loading,
    error,
    fallbackNotice,
    progress: safePlan ? progress : EMPTY_PROGRESS,
    selectCareer,
    regenerate,
    toggleMilestone: handleToggleMilestone,
    updateResourceStatus: handleUpdateResourceStatus,
    switchToPersonal,
  };
}
