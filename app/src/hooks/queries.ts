import { api } from '@/services/api';
import { useQuery } from './useQuery';

/**
 * Query keys are namespaced so mutations can invalidate by prefix,
 * e.g. invalidate('moods') after logging a mood.
 */
export const useMoods = (days = 30) => useQuery(`moods:${days}`, () => api.wellness.listMoods(days));
export const useCheckins = () => useQuery('checkins', () => api.wellness.listCheckins());
export const useJournal = () => useQuery('journal', () => api.wellness.listJournal());
export const useChatSessions = () => useQuery('chatSessions', () => api.chat.listSessions(), { staleMs: 10_000 });
export const useResources = () => useQuery('resources', () => api.content.listResources(), { staleMs: 5 * 60_000 });
export const useExercises = () => useQuery('exercises', () => api.content.listExercises(), { staleMs: 5 * 60_000 });
export const useMyRequests = () => useQuery('myRequests', () => api.counselling.listMyRequests());
export const useMyAppointments = () => useQuery('myAppointments', () => api.counselling.listMyAppointments());
export const useNotifications = () => useQuery('notifications', () => api.notifications.list(), { staleMs: 15_000 });
export const useSettings = () => useQuery('settings', () => api.content.getSettings(), { staleMs: 5 * 60_000 });
export const useExams = () => useQuery('exams', () => api.wellness.listExams());
export const useGoals = () => useQuery('goals', () => api.wellness.listGoals());
export const useGoalCheckins = (days = 14) => useQuery(`goalCheckins:${days}`, () => api.wellness.listGoalCheckins(days));
export const useActivities = (days = 30) => useQuery(`activities:${days}`, () => api.wellness.listActivities(days));
export const useEnrollments = () => useQuery('enrollments', () => api.wellness.listChallengeEnrollments());
export const useWaitlist = () => useQuery('waitlist', () => api.booking.listWaitlist());
export const useSupportServices = () => useQuery('supportServices', () => api.content.listSupportServices(), { staleMs: 10 * 60_000 });
export const usePeerPosts = (topic: string | null) =>
  useQuery(`peerPosts:${topic ?? 'all'}`, () => api.peer.listPosts((topic as never) ?? null), { staleMs: 15_000 });
