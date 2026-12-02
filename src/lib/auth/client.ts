"use client";

import { createAuthClient } from "better-auth/react";

/**
 * Browser-safe Better Auth client. Relies on HttpOnly cookies; never stores secrets or tokens.
 */
export const authClient = createAuthClient();
