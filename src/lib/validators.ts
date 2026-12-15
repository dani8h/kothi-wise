import { z } from "zod";

const normalisedEmail = z.preprocess(
  (value) => (typeof value === "string" ? value.trim().toLowerCase() : value),
  z.email("Enter a valid email address"),
);

const currency = z.preprocess(
  (value) =>
    typeof value === "string" && value.trim() !== ""
      ? value.trim().toUpperCase()
      : undefined,
  z
    .string()
    .length(3, "Use a 3-letter currency code such as USD")
    .default("USD"),
);

/** Amount as typed by a human ("12.34") or sent by code (12.34). */
const amountInput = z.union([z.string().trim().min(1), z.number()]);

export const registerSchema = z.object({
  name: z.string().trim().min(1, "Enter your name").max(80),
  email: normalisedEmail,
  password: z
    .string()
    .min(8, "Use at least 8 characters")
    .max(200, "That password is too long"),
});

export const loginSchema = z.object({
  email: normalisedEmail,
  password: z.string().min(1, "Enter your password"),
});

export const createGroupSchema = z.object({
  name: z.string().trim().min(1, "Give the group a name").max(80),
  description: z.string().trim().max(300).optional(),
  currency,
});

/**
 * Written out rather than `createGroupSchema.partial()`: the create schema
 * defaults currency to USD, which on a partial update would quietly rewrite
 * the currency of any group whose PATCH left it out.
 */
export const updateGroupSchema = z.object({
  name: z.string().trim().min(1, "Give the group a name").max(80).optional(),
  description: z.string().trim().max(300).optional(),
  currency: z.preprocess(
    (value) =>
      typeof value === "string" && value.trim() !== ""
        ? value.trim().toUpperCase()
        : undefined,
    z.string().length(3, "Use a 3-letter currency code such as USD").optional(),
  ),
});

export const splitModeSchema = z.enum(["equal", "exact", "shares", "percent"]);

export const participantSchema = z.object({
  userId: z.string().min(1),
  /** Exact amount, share count or percentage, depending on the split mode. */
  value: z.union([z.string().trim(), z.number()]).optional(),
});

export const createExpenseSchema = z.object({
  description: z.string().trim().min(1, "What was it for?").max(140),
  amount: amountInput,
  paidById: z.string().min(1, "Pick who paid"),
  splitMode: splitModeSchema.default("equal"),
  participants: z
    .array(participantSchema)
    .min(1, "Pick at least one person to split between"),
  notes: z.string().trim().max(500).optional(),
  spentAt: z.string().optional(),
});

export const updateExpenseSchema = createExpenseSchema;

export const createSettlementSchema = z.object({
  /** Defaults to the signed-in user. */
  fromUserId: z.string().min(1).optional(),
  toUserId: z.string().min(1, "Pick who was paid"),
  amount: amountInput,
  note: z.string().trim().max(200).optional(),
});

export const createInviteSchema = z.object({
  email: normalisedEmail.optional(),
  expiresInDays: z.coerce.number().int().min(1).max(90).default(14),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type CreateGroupInput = z.infer<typeof createGroupSchema>;
export type CreateExpenseInput = z.infer<typeof createExpenseSchema>;
export type CreateSettlementInput = z.infer<typeof createSettlementSchema>;
export type CreateInviteInput = z.infer<typeof createInviteSchema>;
export type SplitModeInput = z.infer<typeof splitModeSchema>;
