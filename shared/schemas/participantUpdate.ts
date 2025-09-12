// Validation schemas for participant updates
import { z } from 'zod';

export const participantUpdateSchema = z.object({
  isMuted: z.boolean().optional(),
  isVideoOff: z.boolean().optional(),
});

export type ParticipantUpdate = z.infer<typeof participantUpdateSchema>;