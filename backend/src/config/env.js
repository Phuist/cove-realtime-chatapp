import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const envSchema = z.object({
  PORT: z.string().default("5000"),
  FRONTEND_DIST_DIR: z.string().min(1).optional(),
  SWAGGER_ENABLED: z.enum(["true", "false"]).transform((value) => value === "true").optional(),
  MONGODB_URI: z.string().default("mongodb://localhost:27017/whatsapp-clone"),
  REDIS_URL: z.url({ protocol: /^rediss?$/ }).optional(),
  TURN_KEY_ID: z.string().trim().min(1).optional(),
  TURN_KEY_API_TOKEN: z.string().trim().min(1).optional(),
  CLIENT_URL: z.string().default("http://localhost:5173"),
  GITHUB_CLIENT_ID: z.string().trim().min(1).optional(),
  GITHUB_CLIENT_SECRET: z.string().trim().min(1).optional(),
  GITHUB_REDIRECT_URI: z.url({ protocol: /^https?$/ }).optional(),
  GOOGLE_CLIENT_ID: z.string().trim().min(1).optional(),
  GOOGLE_CLIENT_SECRET: z.string().trim().min(1).optional(),
  GOOGLE_REDIRECT_URI: z.url({ protocol: /^https?$/ }).optional(),
  ACCESS_TOKEN_SECRET: z.string().min(32),
  ACCESS_TOKEN_EXPIRES_IN: z.string().default("15m"),
  REFRESH_TOKEN_SECRET: z.string().min(32),
  REFRESH_TOKEN_EXPIRES_IN: z.string().default("7d"),
  SUPABASE_URL: z.url({ protocol: /^https$/ }).optional(),
  SUPABASE_SECRET_KEY: z.string().regex(/^sb_secret_.+/).optional(),
  SUPABASE_STORAGE_BUCKET: z.string().min(1).default("cove-media"),
}).refine((config) => Boolean(config.GOOGLE_CLIENT_ID) === Boolean(config.GOOGLE_CLIENT_SECRET), {
  path: ["GOOGLE_CLIENT_SECRET"],
  message: "GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must be configured together",
}).refine((config) => Boolean(config.GITHUB_CLIENT_ID) === Boolean(config.GITHUB_CLIENT_SECRET), {
  path: ["GITHUB_CLIENT_SECRET"],
  message: "GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET must be configured together",
}).refine((config) => Boolean(config.TURN_KEY_ID) === Boolean(config.TURN_KEY_API_TOKEN), {
  path: ["TURN_KEY_API_TOKEN"],
  message: "TURN_KEY_ID and TURN_KEY_API_TOKEN must be configured together",
}).refine((config) => config.ACCESS_TOKEN_SECRET !== config.REFRESH_TOKEN_SECRET, {
  path: ["REFRESH_TOKEN_SECRET"],
  message: "ACCESS_TOKEN_SECRET and REFRESH_TOKEN_SECRET must be different",
});

const _env = envSchema.safeParse(process.env);

if (!_env.success) {
  console.error("❌ Invalid environment variables:", _env.error.format());
  process.exit(1);
}

export const env = _env.data;
