import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/features/auth/auth-provider';
import { apiRequest } from '@/lib/api';

/** Complaints / help requests, from the website's /api/v1/complaints. */

export type ComplaintStatus = 'open' | 'in_review' | 'resolved' | 'closed';

export type ComplaintMessage = { id: string; from: 'player' | 'owner' | 'admin'; name: string; text: string; at: string; mine: boolean };

export type Complaint = {
  id: string;
  ref: string;
  category: string;
  categoryLabel: string;
  subject: string;
  status: ComplaintStatus;
  createdAt: string;
  lastMessageAt: string;
  lastMessageBy: 'player' | 'owner' | 'admin' | null;
  venue: { id: string; name: string } | null;
  booking: { id: string; date: string; time: string; ground: string | null; status: string; pricePaise: number } | null;
  messages?: ComplaintMessage[];
  lastMessage?: { from: string; text: string } | null;
};

export const CATEGORIES: { key: string; label: string; needsVenue: boolean }[] = [
  { key: 'booking', label: 'Booking problem', needsVenue: true },
  { key: 'no_show', label: 'Venue closed / didn’t honour booking', needsVenue: true },
  { key: 'ground_condition', label: 'Ground condition', needsVenue: true },
  { key: 'staff', label: 'Venue staff', needsVenue: true },
  { key: 'payment', label: 'Payment', needsVenue: true },
  { key: 'refund', label: 'Refund', needsVenue: true },
  { key: 'app', label: 'CrickRate app', needsVenue: false },
  { key: 'other', label: 'Something else', needsVenue: false },
];

export const STATUS_TEXT: Record<ComplaintStatus, string> = {
  open: 'Open',
  in_review: 'Being looked into',
  resolved: 'Resolved',
  closed: 'Closed',
};

const keys = {
  list: (uid?: string) => ['complaints', uid] as const,
  one: (uid: string | undefined, id: string) => ['complaints', uid, id] as const,
};

export function useComplaints() {
  const uid = useAuth().firebaseUser?.uid;
  return useQuery({
    queryKey: keys.list(uid),
    queryFn: ({ signal }) => apiRequest<{ complaints: Complaint[] }>('/api/v1/complaints', { auth: true, signal }).then((r) => r.complaints),
    enabled: !!uid,
    staleTime: 30_000,
  });
}

export function useComplaint(id: string) {
  const uid = useAuth().firebaseUser?.uid;
  return useQuery({
    queryKey: keys.one(uid, id),
    queryFn: ({ signal }) =>
      apiRequest<{ complaint: Complaint }>(`/api/v1/complaints/${id}`, { auth: true, signal }).then((r) => r.complaint),
    enabled: !!uid,
    // Pick up replies from the venue or CrickRate while the thread is open.
    refetchInterval: (q) => (q.state.data && q.state.data.status !== 'closed' ? 30_000 : false),
  });
}

function useComplaintMutation<T>(fn: (input: T) => Promise<Complaint>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['complaints'] }),
  });
}

export function useOpenComplaint() {
  return useComplaintMutation((body: { category: string; text: string; bookingId?: string; subject?: string }) =>
    apiRequest<{ complaint: Complaint }>('/api/v1/complaints', { method: 'POST', body, auth: true }).then((r) => r.complaint),
  );
}

export function useReply(id: string) {
  return useComplaintMutation((text: string) =>
    apiRequest<{ complaint: Complaint }>(`/api/v1/complaints/${id}/messages`, { method: 'POST', body: { text }, auth: true }).then(
      (r) => r.complaint,
    ),
  );
}

export function useCloseComplaint(id: string) {
  return useComplaintMutation(() =>
    apiRequest<{ complaint: Complaint }>(`/api/v1/complaints/${id}/close`, { method: 'POST', body: {}, auth: true }).then((r) => r.complaint),
  );
}
