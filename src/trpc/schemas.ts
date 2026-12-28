import { z } from "zod";

/**
 * A PocketBase record ID. Always use this for IDs from the client: they end up in
 * filter strings run by the superuser client, so a free-form string could rewrite
 * the filter and reach other users' records.
 */
export const recordIdSchema = z.string().regex(/^[a-zA-Z0-9]{15}$/, "Invalid ID");
