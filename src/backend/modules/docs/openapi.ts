import { errorStatus, type ErrorCode } from "../../errors/error-codes";
import { billingPaths } from "./openapi.billing";
import { assignmentPaths } from "./openapi.assignments";
import { reportPaths } from "./openapi.reports";
import { contractPaths } from "./openapi.contracts";
import { depositPaths } from "./openapi.deposits";
import { inventoryPaths } from "./openapi.inventory";
import { ledgerPaths } from "./openapi.ledger";
import { propertyPaths } from "./openapi.properties";
import { tenantPaths } from "./openapi.tenants";

// OpenAPI 3.1 contract for the G02 authentication and G13 billing endpoints. Keep it in step
// with auth.controller.ts and docs/API.md when those change.

const error = (codes: ErrorCode[], description: string) => ({
  description,
  content: {
    "application/json": {
      schema: { $ref: "#/components/schemas/Error" },
      examples: Object.fromEntries(
        codes.map((code) => [code, { value: { error: code } }]),
      ),
    },
  },
});

const originNote =
  "Requires the Origin header to equal AUTH_URL. Returns 403 for cross-site requests and whenever DEMO_MODE is on.";

export const openApiDocument = {
  openapi: "3.1.0",
  info: {
    title:
      "Summit Rentals API · authentication, properties, tenants, billing and tenant ledger",
    version: "0.1.0",
    description:
      "Password recovery, reset, session and account disabling. Use Swagger UI from the same origin as AUTH_URL so the Origin check passes and Auth.js cookies are sent. To call the disable endpoint, first get a CSRF token, then sign in through the credentials callback.",
  },
  servers: [{ url: "/", description: "Current origin" }],
  tags: [
    { name: "Session", description: "Auth.js routes under /api/auth" },
    { name: "Recovery", description: "Public, rate-limited password recovery" },
    { name: "Accounts", description: "Super administrator account controls" },
    {
      name: "Billing",
      description: "Monthly invoice generation and penalties",
    },
    {
      name: "Properties",
      description: "Buildings, room totals and archiving",
    },
    {
      name: "Rooms",
      description: "Rooms, status and maintenance",
    },
    {
      name: "Inventory",
      description: "Supplies in stock for each property",
    },
    {
      name: "Expenses",
      description: "Recorded costs",
    },
    {
      name: "Tenants",
      description: "Move-in registration",
    },
    {
      name: "Contracts",
      description: "Terms, occupants, agreements, renewal and checkout",
    },
    {
      name: "Security deposits",
      description: "Money held for tenants and how it was settled",
    },
    {
      name: "Tenant ledger",
      description: "Tenant balances, statements and recorded payments",
    },
  ],
  paths: {
    "/api/auth/csrf": {
      get: {
        tags: ["Session"],
        summary: "Get an Auth.js CSRF token",
        description:
          "Sets the CSRF cookie. Send the returned token as csrfToken when signing in or out.",
        responses: {
          "200": {
            description: "CSRF token",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["csrfToken"],
                  properties: { csrfToken: { type: "string" } },
                },
              },
            },
          },
        },
      },
    },
    "/api/auth/callback/credentials": {
      post: {
        tags: ["Session"],
        summary: "Sign in with email and password",
        description:
          "On success Auth.js sets the session cookie and redirects. A failed sign-in redirects with an error query parameter instead. Sign-in is refused while DEMO_MODE is on.",
        requestBody: {
          required: true,
          content: {
            "application/x-www-form-urlencoded": {
              schema: {
                type: "object",
                required: ["csrfToken", "email", "password"],
                properties: {
                  csrfToken: { type: "string" },
                  email: { type: "string", format: "email", maxLength: 254 },
                  password: {
                    type: "string",
                    format: "password",
                    minLength: 6,
                    maxLength: 128,
                  },
                  callbackUrl: { type: "string", example: "/en/dashboard" },
                },
              },
            },
          },
        },
        responses: {
          "302": {
            description: "Redirect after a successful or failed sign-in",
          },
        },
      },
    },
    "/api/auth/session": {
      get: {
        tags: ["Session"],
        summary: "Read the current session",
        description:
          "Returns null when signed out, disabled or the session was revoked.",
        responses: {
          "200": {
            description: "Session or null",
            content: {
              "application/json": {
                schema: {
                  oneOf: [
                    { $ref: "#/components/schemas/Session" },
                    { type: "null" },
                  ],
                },
              },
            },
          },
        },
      },
    },
    "/api/auth/signout": {
      post: {
        tags: ["Session"],
        summary: "Sign out and delete the session record",
        requestBody: {
          required: true,
          content: {
            "application/x-www-form-urlencoded": {
              schema: {
                type: "object",
                required: ["csrfToken"],
                properties: { csrfToken: { type: "string" } },
              },
            },
          },
        },
        responses: { "302": { description: "Redirect after sign-out" } },
      },
    },
    "/api/v1/auth/forgot-password": {
      post: {
        tags: ["Recovery"],
        summary: "Request a password reset link",
        description: `Always returns 202, whether or not the address belongs to an eligible account. Delivery happens after the response. Limited to 60 requests a minute. ${originNote}`,
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                additionalProperties: false,
                required: ["email"],
                properties: {
                  email: { type: "string", format: "email", maxLength: 254 },
                },
              },
              example: { email: "owner@example.test" },
            },
          },
        },
        responses: {
          "202": { description: "Accepted" },
          "400": error(["INVALID_INPUT"], "Malformed body or email"),
          "403": error(["FORBIDDEN"], "Origin check failed or demo mode"),
          "415": error(["UNSUPPORTED_MEDIA"], "Body is not application/json"),
          "429": error(["TOO_MANY_REQUESTS"], "Rate limit reached"),
        },
      },
    },
    "/api/v1/auth/reset-password": {
      post: {
        tags: ["Recovery"],
        summary: "Set a new password with a reset token",
        description: `Consumes the single-use token, sets the password and revokes every session and reset link for the account. A reused, expired or unknown token returns 400. Limited to 60 requests a minute. ${originNote}`,
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                additionalProperties: false,
                required: ["token", "password"],
                properties: {
                  token: {
                    type: "string",
                    pattern: "^[A-Za-z0-9_-]{43}$",
                    description: "Token from the reset link fragment",
                  },
                  password: {
                    type: "string",
                    format: "password",
                    minLength: 6,
                    maxLength: 128,
                  },
                },
              },
              example: {
                token: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
                password: "synthetic-password-1",
              },
            },
          },
        },
        responses: {
          "204": { description: "Password changed and sessions revoked" },
          "400": error(
            ["INVALID_INPUT"],
            "Invalid body, or the link is reused, expired or unknown",
          ),
          "403": error(["FORBIDDEN"], "Origin check failed or demo mode"),
          "415": error(["UNSUPPORTED_MEDIA"], "Body is not application/json"),
          "429": error(["TOO_MANY_REQUESTS"], "Rate limit reached"),
        },
      },
    },
    "/api/v1/users/{id}/disable": {
      post: {
        tags: ["Accounts"],
        summary: "Disable another account",
        description: `Super administrators only. Disables the account, revokes its sessions and reset links, and writes one audit event. Repeating the request returns 204 without another audit event. ${originNote}`,
        security: [{ sessionCookie: [] }],
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string", minLength: 1 },
            example: "default-owner",
          },
        ],
        responses: {
          "204": { description: "Account disabled" },
          "400": error(["INVALID_INPUT"], "Invalid user ID"),
          "401": error(["UNAUTHENTICATED"], "No active session"),
          "403": error(
            ["FORBIDDEN"],
            "Not a super administrator, the actor's own account, origin check failed or demo mode",
          ),
          "404": error(["NOT_FOUND"], "No such user"),
        },
      },
    },
    ...propertyPaths(error),
    ...inventoryPaths(error),
    ...billingPaths(error),
    ...tenantPaths(error),
    ...contractPaths(error),
    ...assignmentPaths(error),
    ...reportPaths(error),
    ...depositPaths(error),
    ...ledgerPaths(error),
  },
  components: {
    securitySchemes: {
      sessionCookie: {
        type: "apiKey",
        in: "cookie",
        name: "authjs.session-token",
        description:
          "Set by signing in. Over HTTPS the cookie is named __Secure-authjs.session-token. The browser sends it automatically.",
      },
    },
    schemas: {
      Error: {
        type: "object",
        required: ["error"],
        properties: {
          error: {
            type: "string",
            enum: Object.keys(errorStatus),
          },
        },
      },
      Session: {
        type: "object",
        properties: {
          user: {
            type: "object",
            properties: {
              id: { type: "string" },
              name: { type: ["string", "null"] },
              email: { type: ["string", "null"] },
            },
          },
          expires: { type: "string", format: "date-time" },
        },
      },
    },
  },
} as const;
