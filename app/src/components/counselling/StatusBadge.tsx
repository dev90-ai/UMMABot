import { Badge, type Tone } from '@/components/ui';
import { STATUS_LABEL } from '@/data/labels';
import type { Appointment, CounsellingStatus } from '@/types/domain';

const TONE: Record<CounsellingStatus, Tone> = {
  pending: 'warning',
  assigned: 'info',
  scheduled: 'primary',
  completed: 'success',
  cancelled: 'neutral',
};

export function RequestStatusBadge({ status }: { status: CounsellingStatus }) {
  return <Badge label={STATUS_LABEL[status]} tone={TONE[status]} />;
}

const APPT_TONE: Record<Appointment['status'], Tone> = { scheduled: 'primary', completed: 'success', cancelled: 'neutral' };
const APPT_LABEL: Record<Appointment['status'], string> = { scheduled: 'Scheduled', completed: 'Completed', cancelled: 'Cancelled' };

export function AppointmentStatusBadge({ status }: { status: Appointment['status'] }) {
  return <Badge label={APPT_LABEL[status]} tone={APPT_TONE[status]} />;
}
