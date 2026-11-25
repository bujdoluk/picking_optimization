import { z } from 'zod';

export const HealthResponseSchema = z
  .object({
    status: z.literal('ok'),
    uptime: z.number().meta({ description: 'Process uptime in seconds' }),
  })
  .meta({ id: 'HealthResponse', example: { status: 'ok', uptime: 42.13 } });

export type HealthResponse = z.infer<typeof HealthResponseSchema>;
