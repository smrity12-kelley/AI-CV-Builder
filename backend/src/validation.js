import { z } from 'zod';

const uuidSchema = z.uuid();

export function isUuid(value) {
  return uuidSchema.safeParse(value).success;
}
