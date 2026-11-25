import { z } from 'zod';

export const HelloResponseSchema = z
  .object({
    message: z.string(),
  })
  .meta({ id: 'HelloResponse', example: { message: 'Hello World' } });

export type HelloResponse = z.infer<typeof HelloResponseSchema>;
