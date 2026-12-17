import swaggerUi from "swagger-ui-express";

// Swagger definition
const swaggerSpec = {
  openapi: "3.0.0",
  info: {
    title: "Soulties API",
    version: "1.0",
    description: "Manually defined API documentation for all routes",
  },
  servers: [{ url: "http://localhost:4000/v1/api" }],
  paths: {
    // Auth
    "/auth/register": {
      post: {
        summary: "Register a new user (one-shot full profile)",
        description:
          "Create a new user and full profile in a single request. This endpoint creates User, UserProfile, AstrologicalProfile, PrivacySettings and links hobbies/interests/socialActivities. Required fields are enforced — missing required fields return validation errors.",
        tags: ["Auth"],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  // Core auth
                  email: {
                    type: "string",
                    format: "email",
                    example: "kashan@example.com",
                  },
                  password: { type: "string", example: "P@ssw0rd!23" },
                  fullName: { type: "string", example: "Kashan Ali" },
                  phoneNumber: { type: "string", example: "+923001234567" },

                  // Profile
                  gender: {
                    type: "string",
                    enum: ["male", "female", "other"],
                    example: "male",
                  },
                  dateOfBirth: {
                    type: "string",
                    format: "date",
                    example: "1995-05-21",
                  },
                  profileImage: {
                    type: "string",
                    format: "uri",
                    example: "https://cdn.example.com/avatar.jpg",
                  },
                  bio: {
                    type: "string",
                    example: "Fullstack dev who loves coding",
                  },

                  // Astrological
                  locationOfBirth: {
                    type: "string",
                    example: "Karachi, Pakistan",
                  },
                  timeOfBirth: {
                    type: "string",
                    example: "10:30",
                    description: "Local time (HH:mm or human readable string)",
                  },

                  // Lifestyle (arrays of IDs — use UUID strings)
                  hobbies: {
                    type: "array",
                    items: { type: "string", description: "Hobby ID (UUID)" },
                    example: ["hobby-id-uuid-1", "hobby-id-uuid-2"],
                  },
                  interests: {
                    type: "array",
                    items: {
                      type: "string",
                      description: "Interest ID (UUID)",
                    },
                    example: ["interest-id-uuid-1"],
                  },
                  socialActivities: {
                    type: "array",
                    items: {
                      type: "string",
                      description: "SocialActivity ID (UUID)",
                    },
                    example: ["social-activity-id-uuid-1"],
                  },

                  // Privacy
                  isPrivate: { type: "boolean", example: false },
                  showLocation: { type: "boolean", example: true },
                },
                required: [
                  "email",
                  "password",
                  "fullName",
                  "gender",
                  "dateOfBirth",
                  "locationOfBirth",
                  "timeOfBirth",
                ],
                example: {
                  email: "kashan@example.com",
                  password: "P@ssw0rd!23",
                  fullName: "Kashan Ali",
                  phoneNumber: "+923001234567",
                  gender: "male",
                  dateOfBirth: "1995-05-21",
                  profileImage: "https://cdn.example.com/avatar.jpg",
                  bio: "Fullstack dev who loves coding",
                  locationOfBirth: "Karachi, Pakistan",
                  timeOfBirth: "10:30",
                  hobbies: ["hobby-id-uuid-1", "hobby-id-uuid-2"],
                  interests: ["interest-id-uuid-1"],
                  socialActivities: ["social-activity-id-uuid-1"],
                  isPrivate: false,
                  showLocation: true,
                },
              },
            },
          },
        },
        responses: {
          200: {
            description:
              "Registration successful. Returns created user id, email and OTP for verification.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    success: { type: "boolean", example: true },
                    message: {
                      type: "string",
                      example:
                        "User registered successfully. Please verify your email.",
                    },
                    data: {
                      type: "object",
                      properties: {
                        id: { type: "string", example: "user-uuid-1234" },
                        email: {
                          type: "string",
                          format: "email",
                          example: "kashan@example.com",
                        },
                        otp: { type: "string", example: "123456" },
                      },
                    },
                  },
                },
              },
            },
          },
          400: {
            description:
              "Validation error (missing/invalid fields). Response contains array of errors.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    success: { type: "boolean", example: false },
                    message: { type: "string", example: "Validation error" },
                    errors: {
                      type: "array",
                      items: {
                        type: "object",
                        properties: {
                          field: { type: "string", example: "email" },
                          message: {
                            type: "string",
                            example: "Email is required",
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          409: {
            description: "Conflict - user with email already exists.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    success: { type: "boolean", example: false },
                    message: { type: "string", example: "User already exists" },
                  },
                },
              },
            },
          },
          500: { description: "Internal server error" },
        },
      },
    },
    "/auth/check-email": {
      post: {
        summary: "Check if email is unique",
        tags: ["Auth"],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  email: { type: "string", format: "email", example: "test@example.com" },
                },
                required: ["email"],
              },
            },
          },
        },
        responses: {
          200: {
            description: "Email uniqueness status",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    success: { type: "boolean", example: true },
                    message: { type: "string", example: "Email is unique" },
                    data: {
                      type: "object",
                      properties: {
                        isUnique: { type: "boolean", example: true },
                      },
                    },
                  },
                },
              },
            },
          },
          400: { description: "Validation error" },
        },
      },
    },
    "/auth/check-phone": {
      post: {
        summary: "Check if phone number is unique",
        tags: ["Auth"],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  phoneNumber: { type: "string", example: "+1234567890" },
                },
                required: ["phoneNumber"],
              },
            },
          },
        },
        responses: {
          200: {
            description: "Phone uniqueness status",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    success: { type: "boolean", example: true },
                    message: { type: "string", example: "Phone number is unique" },
                    data: {
                      type: "object",
                      properties: {
                        isUnique: { type: "boolean", example: true },
                      },
                    },
                  },
                },
              },
            },
          },
          400: { description: "Validation error" },
        },
      },
    },
    "/auth/login": {
      post: {
        summary: "Login user with email and password",
        tags: ["Auth"],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  email: { type: "string", format: "email" },
                  password: { type: "string" },
                },
                required: ["email", "password"],
              },
            },
          },
        },
        responses: {
          200: {
            description: "Login successful",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    user: {
                      type: "object",
                      properties: {
                        id: { type: "string" },
                        fullName: { type: "string" },
                        email: { type: "string" },
                        phoneNumber: { type: "string" },
                        createdAt: { type: "string", format: "date-time" },
                        updatedAt: { type: "string", format: "date-time" },
                      },
                    },
                    accessToken: { type: "string" },
                    refreshToken: { type: "string" },
                  },
                },
              },
            },
          },
          401: { description: "Invalid credentials" },
          403: { description: "Account not verified" },
          400: { description: "Validation error" },
        },
      },
    },
    "/auth/refresh": {
      post: {
        summary: "Refresh access token using refresh token",
        tags: ["Auth"],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: { refreshToken: { type: "string" } },
                required: ["refreshToken"],
              },
            },
          },
        },
        responses: {
          200: {
            description: "Token refreshed successfully",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    accessToken: { type: "string" },
                    refreshToken: { type: "string" },
                  },
                },
              },
            },
          },
          400: { description: "Validation error" },
          401: { description: "Invalid or expired refresh token" },
        },
      },
    },
    "/auth/logout": {
      post: {
        summary: "Logout user (invalidate refresh token)",
        tags: ["Auth"],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: { refreshToken: { type: "string" } },
                required: ["refreshToken"],
              },
            },
          },
        },
        responses: {
          200: { description: "Logged out successfully" },
          400: { description: "Validation error" },
          404: { description: "Token not found" },
        },
      },
    },
    "/auth/password/request": {
      post: {
        summary: "Request password reset",
        tags: ["Auth"],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: { email: { type: "string", format: "email" } },
                required: ["email"],
              },
            },
          },
        },
        responses: {
          200: { description: "Password reset code sent" },
          400: { description: "Validation error" },
          404: { description: "User not found" },
        },
      },
    },
    "/auth/password/reset": {
      post: {
        summary: "Reset password using code",
        tags: ["Auth"],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  email: { type: "string" },
                  code: { type: "string" },
                  newPassword: { type: "string" },
                },
                required: ["email", "code", "newPassword"],
              },
            },
          },
        },
        responses: {
          200: { description: "Password reset successful" },
          400: { description: "Validation error" },
          401: { description: "Invalid or expired code" },
          404: { description: "User not found" },
        },
      },
    },
    "/auth/verify": {
      post: {
        summary: "Verify account with code",
        tags: ["Auth"],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  email: { type: "string" },
                  code: { type: "string" },
                },
                required: ["email", "code"],
              },
            },
          },
        },
        responses: {
          200: { description: "Account verified successfully" },
          400: { description: "Validation error" },
          401: { description: "Invalid or expired code" },
          404: { description: "User not found" },
        },
      },
    },
    "/auth/verify/resend": {
      post: {
        summary: "Resend account verification code",
        tags: ["Auth"],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: { email: { type: "string" } },
                required: ["email"],
              },
            },
          },
        },
        responses: {
          200: { description: "Verification code resent" },
          400: { description: "Validation error" },
          404: { description: "User not found" },
        },
      },
    },
    "/auth/otp/verify": {
      post: {
        summary: "Verify OTP for a user",
        tags: ["Auth"],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  userId: { type: "string" },
                  code: { type: "string" },
                  purpose: { type: "string" },
                },
                required: ["userId", "code", "purpose"],
              },
            },
          },
        },
        responses: {
          200: { description: "OTP verified successfully" },
          400: { description: "Validation error" },
          401: { description: "Invalid or expired OTP" },
        },
      },
    },

    // Users
    "/users": {
      get: {
        summary: "Get all users",
        tags: ["User"],
        responses: {
          200: {
            description: "List of users fetched successfully",
            content: {
              "application/json": {
                schema: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      id: { type: "string" },
                      fullName: { type: "string" },
                      email: { type: "string" },
                      phoneNumber: { type: "string" },
                      createdAt: { type: "string", format: "date-time" },
                      updatedAt: { type: "string", format: "date-time" },
                      profile: {
                        type: "object",
                        properties: {
                          gender: { type: "string" },
                          dateOfBirth: { type: "string", format: "date" },
                          country: { type: "string" },
                          profileImage: { type: "string" },
                          bio: { type: "string" },
                        },
                      },
                      subscription: {
                        type: "object",
                        properties: {
                          plan: {
                            type: "object",
                            properties: {
                              name: { type: "string" },
                              price: { type: "number" },
                            },
                          },
                          billingCycle: { type: "string" },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          500: { description: "Failed to fetch users" },
        },
      },
    },
    "/users/me": {
      get: {
        summary: "Get current logged-in user's profile",
        tags: ["User"],
        responses: {
          200: {
            description: "Profile fetched successfully",
            content: { "application/json": { schema: { type: "object" } } },
          },
          404: { description: "User not found" },
          500: { description: "Failed to fetch profile" },
        },
      },
      patch: {
        summary: "Update logged-in user's profile",
        tags: ["User"],
        requestBody: {
          required: true,
          content: { "application/json": { schema: { type: "object" } } },
        },
        responses: {
          200: {
            description: "Profile updated successfully",
            content: { "application/json": { schema: { type: "object" } } },
          },
          500: { description: "Failed to update profile" },
        },
      },
    },
    "/users/me/change-password": {
      post: {
        summary: "Change password for logged-in user",
        tags: ["User"],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  oldPassword: { type: "string" },
                  newPassword: { type: "string" },
                },
                required: ["oldPassword", "newPassword"],
              },
            },
          },
        },
        responses: {
          200: { description: "Password changed successfully" },
          400: { description: "Validation error" },
          401: { description: "Old password is incorrect" },
          404: { description: "User not found" },
          500: { description: "Failed to change password" },
        },
      },
    },
    "/users/me": {
      delete: {
        summary: "Delete logged-in user's account",
        tags: ["User"],
        responses: {
          200: { description: "Account deleted successfully" },
          500: { description: "Failed to delete account" },
        },
      },
    },

    // Blog
    "/blog": {
      get: {
        summary: "Get all blogs",
        tags: ["Blog"],
        responses: { 200: { description: "List of blogs" } },
      },
    },
    "/blog/{id}": {
      get: {
        summary: "Get blog by ID",
        tags: ["Blog"],
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          200: { description: "Blog data" },
          404: { description: "Not found" },
        },
      },
    },

    // Complaint
    "/complaint": {
      get: {
        summary: "Get all complaints",
        tags: ["Complaint"],
        responses: { 200: { description: "List of complaints" } },
      },
    },
    "/complaint/{id}": {
      get: {
        summary: "Get complaint by ID",
        tags: ["Complaint"],
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          200: { description: "Complaint data" },
          404: { description: "Not found" },
        },
      },
    },

    // Admin routes
    "/admin": {
      get: {
        summary: "Get all admins",
        tags: ["Admin"],
        security: [{ bearerAuth: [] }],
        responses: {
          200: { description: "Admins fetched successfully" },
          401: { description: "Unauthorized" },
          500: { description: "Internal server error" },
        },
      },
      post: {
        summary: "Create a new admin",
        tags: ["Admin"],
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  fullName: { type: "string", example: "John Doe" },
                  email: { type: "string", example: "admin@example.com" },
                  password: { type: "string", example: "password123" },
                  role: { type: "string", example: "SUPER_ADMIN" },
                },
                required: ["fullName", "email", "password", "role"],
              },
            },
          },
        },
        responses: {
          201: { description: "Admin created successfully" },
          400: { description: "Validation error" },
          401: { description: "Unauthorized" },
          500: { description: "Internal server error" },
        },
      },
      delete: {
        summary: "Delete all admins (if implemented)",
        tags: ["Admin"],
        security: [{ bearerAuth: [] }],
        responses: {
          200: { description: "All admins deleted successfully" },
          401: { description: "Unauthorized" },
          500: { description: "Internal server error" },
        },
      },
    },

    "/admin/me": {
      get: {
        summary: "Get profile of logged-in admin",
        tags: ["Admin"],
        security: [{ bearerAuth: [] }],
        responses: {
          200: { description: "Admin profile fetched successfully" },
          401: { description: "Unauthorized" },
          404: { description: "Admin not found" },
          500: { description: "Internal server error" },
        },
      },
    },

    "/admin/:id": {
      patch: {
        summary: "Update admin by ID",
        tags: ["Admin"],
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  fullName: { type: "string" },
                  email: { type: "string" },
                  role: { type: "string" },
                },
              },
            },
          },
        },
        responses: {
          200: { description: "Admin updated successfully" },
          401: { description: "Unauthorized" },
          404: { description: "Admin not found" },
          500: { description: "Internal server error" },
        },
      },
      delete: {
        summary: "Delete admin by ID",
        tags: ["Admin"],
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          200: { description: "Admin deleted successfully" },
          401: { description: "Unauthorized" },
          404: { description: "Admin not found" },
          500: { description: "Internal server error" },
        },
      },
    },

    "/admin/me/change-password": {
      post: {
        summary: "Change password of logged-in admin",
        tags: ["Admin"],
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  oldPassword: { type: "string", example: "oldPassword123" },
                  newPassword: { type: "string", example: "newPassword456" },
                },
                required: ["oldPassword", "newPassword"],
              },
            },
          },
        },
        responses: {
          200: { description: "Password changed successfully" },
          400: { description: "Validation error" },
          401: { description: "Unauthorized or incorrect old password" },
          404: { description: "Admin not found" },
          500: { description: "Internal server error" },
        },
      },
    },

    "/admin/auth/login": {
      post: {
        summary: "Admin login",
        tags: ["Admin Auth"],
        responses: { 200: { description: "Logged in" } },
      },
    },

    "/admin/audit-logs": {
      get: {
        summary: "Get all admin audit logs",
        tags: ["Audit Logs"],
        parameters: [
          {
            name: "adminId",
            in: "query",
            required: false,
            schema: { type: "string" },
          },
          {
            name: "skip",
            in: "query",
            required: false,
            schema: { type: "integer", default: 0 },
          },
          {
            name: "take",
            in: "query",
            required: false,
            schema: { type: "integer", default: 50 },
          },
        ],
        responses: {
          200: { description: "Audit logs fetched successfully" },
          500: { description: "Internal server error" },
        },
      },
    },
    "/admin/audit-logs/{id}": {
      get: {
        summary: "Get single audit log by ID",
        tags: ["Audit Logs"],
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          200: { description: "Audit log fetched successfully" },
          404: { description: "Not found" },
        },
      },
      delete: {
        summary: "Delete single audit log by ID",
        tags: ["Audit Logs"],
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          200: { description: "Audit log deleted successfully" },
          404: { description: "Not found" },
        },
      },
    },
    "/admin/audit-logs": {
      delete: {
        summary: "Delete all audit logs",
        tags: ["Audit Logs"],
        responses: {
          200: { description: "All audit logs deleted successfully" },
        },
      },
    },

    "/admin/auth/login": {
      post: {
        summary: "Admin login",
        tags: ["Admin Auth"],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  email: { type: "string", example: "admin@example.com" },
                  password: { type: "string", example: "password123" },
                },
                required: ["email", "password"],
              },
            },
          },
        },
        responses: {
          200: { description: "Login successful with access & refresh tokens" },
          400: { description: "Validation error" },
          401: { description: "Invalid credentials" },
        },
      },
    },
    "/admin/auth/refresh": {
      post: {
        summary: "Refresh admin access token",
        tags: ["Admin Auth"],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: { refreshToken: { type: "string" } },
                required: ["refreshToken"],
              },
            },
          },
        },
        responses: {
          200: { description: "New access token returned" },
          401: { description: "Invalid or missing refresh token" },
        },
      },
    },
    "/admin/auth/logout": {
      post: {
        summary: "Admin logout",
        tags: ["Admin Auth"],
        responses: {
          200: { description: "Logged out successfully" },
          500: { description: "Logout failed" },
        },
      },
    },

    // Social Activity
    "/social-activity": {
      get: {
        summary: "Get social activities",
        tags: ["Social"],
        responses: { 200: { description: "Activities list" } },
      },
    },

    "/reviews": {
      get: {
        summary: "Get all reviews",
        tags: ["App Review"],
        responses: {
          200: { description: "Reviews fetched successfully" },
          500: { description: "Internal server error" },
        },
      },
      post: {
        summary: "Create a new review",
        tags: ["App Review"],
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  rating: {
                    type: "integer",
                    minimum: 1,
                    maximum: 5,
                    example: 5,
                  },
                  comment: { type: "string", example: "Great app!" },
                },
                required: ["rating"],
              },
            },
          },
        },
        responses: {
          200: { description: "Review submitted successfully" },
          400: { description: "Validation error" },
          401: { description: "Unauthorized" },
          500: { description: "Internal server error" },
        },
      },
    },

    "/reviews/me": {
      get: {
        summary: "Get logged-in user's reviews",
        tags: ["App Review"],
        security: [{ bearerAuth: [] }],
        responses: {
          200: { description: "Your reviews fetched successfully" },
          401: { description: "Unauthorized" },
          500: { description: "Internal server error" },
        },
      },
    },

    "/reviews/{id}": {
      patch: {
        summary: "Update a review by ID",
        tags: ["App Review"],
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  rating: { type: "integer", minimum: 1, maximum: 5 },
                  comment: { type: "string" },
                },
              },
            },
          },
        },
        responses: {
          200: { description: "Review updated successfully" },
          400: { description: "Validation error or unauthorized update" },
          401: { description: "Unauthorized" },
          404: { description: "Review not found" },
          500: { description: "Internal server error" },
        },
      },
      delete: {
        summary: "Delete a review by ID",
        tags: ["App Review"],
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          200: { description: "Review deleted successfully" },
          400: { description: "Unauthorized delete attempt" },
          401: { description: "Unauthorized" },
          404: { description: "Review not found" },
          500: { description: "Internal server error" },
        },
      },
    },

    // Astrology
    "/astrology/generate": {
      post: {
        summary: "Generate astrological profile for logged-in user",
        tags: ["Astrology"],
        security: [{ bearerAuth: [] }],
        responses: {
          200: {
            description: "Astrological profile generated successfully",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    sunSign: { type: "string", example: "Aries" },
                    moonSign: { type: "string", example: "Leo" },
                    risingSign: { type: "string", example: "Gemini" },
                    venusSign: { type: "string", example: "Taurus" },
                    marsSign: { type: "string", example: "Scorpio" },
                    forMeToThrive: {
                      type: "string",
                      example: "Meditation daily",
                    },
                    whatICanProvide: { type: "string", example: "Leadership" },
                    userId: { type: "string", example: "1234abcd" },
                    createdAt: { type: "string", format: "date-time" },
                    updatedAt: { type: "string", format: "date-time" },
                  },
                },
              },
            },
          },
          400: { description: "Validation error (e.g., missing DOB)" },
          401: { description: "Unauthorized" },
          404: { description: "User profile not found" },
          500: { description: "Internal server error" },
        },
      },
    },

    "/astrology/profile": {
      get: {
        summary: "Get logged-in user's astrological profile",
        tags: ["Astrology"],
        security: [{ bearerAuth: [] }],
        responses: {
          200: {
            description: "Astrological profile fetched successfully",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    sunSign: { type: "string" },
                    moonSign: { type: "string" },
                    risingSign: { type: "string" },
                    venusSign: { type: "string" },
                    marsSign: { type: "string" },
                    forMeToThrive: { type: "string" },
                    whatICanProvide: { type: "string" },
                    userId: { type: "string" },
                    createdAt: { type: "string", format: "date-time" },
                    updatedAt: { type: "string", format: "date-time" },
                  },
                },
              },
            },
          },
          401: { description: "Unauthorized" },
          404: { description: "Astrological profile not found" },
          500: { description: "Internal server error" },
        },
      },
    },

    "/astrology/updates": {
      get: {
        summary: "Fetch latest astrological updates for logged-in user",
        tags: ["Astrology"],
        security: [{ bearerAuth: [] }],
        responses: {
          200: {
            description: "Astrological updates fetched successfully",
            content: {
              "application/json": {
                schema: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      id: { type: "string", example: "update123" },
                      title: { type: "string", example: "Daily Horoscope" },
                      content: { type: "string", example: "Good luck today!" },
                      userId: { type: "string" },
                      createdAt: { type: "string", format: "date-time" },
                      breakdowns: {
                        type: "array",
                        items: {
                          type: "object",
                          properties: {
                            id: { type: "string" },
                            title: { type: "string" },
                            content: { type: "string" },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          401: { description: "Unauthorized" },
          404: { description: "Astrological profile not found" },
          500: { description: "Internal server error" },
        },
      },
    },

    // Media
    "/media": {
      get: {
        summary: "Get media",
        tags: ["Media"],
        responses: { 200: { description: "Media list" } },
      },
    },

    // Chat
    "/chat": {
      get: {
        summary: "Get chats",
        tags: ["Chat"],
        responses: { 200: { description: "Chat list" } },
      },
    },

    // Match
    "/match": {
      get: {
        summary: "Get matches",
        tags: ["Match"],
        responses: { 200: { description: "Match list" } },
      },
    },

    // Lifestyle
    "/lifestyle": {
      get: {
        summary: "Get lifestyle data",
        tags: ["Lifestyle"],
        responses: { 200: { description: "List" } },
      },
    },

    // Energy Signal
    "/energy-signal": {
      get: {
        summary: "Get energy signals",
        tags: ["Energy"],
        responses: { 200: { description: "Signals list" } },
      },
    },

    // Privacy Settings
    "/privacy-settings": {
      get: {
        summary: "Get privacy settings",
        tags: ["Privacy"],
        responses: { 200: { description: "Settings" } },
      },
    },

    // Content Page
    "/content-page": {
      get: {
        summary: "Get content pages",
        tags: ["Content"],
        responses: { 200: { description: "Pages list" } },
      },
    },

    // Preferences
    "/preferences": {
      get: {
        summary: "Get preferences",
        tags: ["Preferences"],
        responses: { 200: { description: "Preferences list" } },
      },
    },

    // Privacy Policy
    "/privacy-policy": {
      get: {
        summary: "Get privacy policy",
        tags: ["Policy"],
        responses: { 200: { description: "Policy text" } },
      },
    },

    // Subscription
    "/subscription": {
      get: {
        summary: "Get subscriptions",
        tags: ["Subscription"],
        responses: { 200: { description: "Subscription list" } },
      },
    },

    // Notification
    "/notification": {
      get: {
        summary: "Get notifications",
        tags: ["Notification"],
        responses: { 200: { description: "Notification list" } },
      },
    },

    // Feedback
    "/feedback": {
      get: {
        summary: "Get feedback",
        tags: ["Feedback"],
        responses: { 200: { description: "Feedback list" } },
      },
    },

    // Terms
    "/terms": {
      get: {
        summary: "Get latest active Terms and Conditions (public)",
        tags: ["Terms & Conditions"],
        responses: {
          200: {
            description: "Terms and Conditions fetched successfully",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    id: { type: "string" },
                    version: { type: "string" },
                    content: { type: "string" },
                    isActive: { type: "boolean" },
                    createdAt: { type: "string", format: "date-time" },
                    updatedAt: { type: "string", format: "date-time" },
                  },
                },
              },
            },
          },
          404: { description: "No Terms and Conditions found" },
          500: { description: "Failed to fetch Terms and Conditions" },
        },
      },
      post: {
        summary: "Create or update Terms and Conditions (admin-protected)",
        tags: ["Terms & Conditions"],
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  version: { type: "string" },
                  content: { type: "string" },
                  isActive: { type: "boolean", default: true },
                },
                required: ["version", "content"],
              },
            },
          },
        },
        responses: {
          200: {
            description: "Terms and Conditions created/updated successfully",
          },
          400: { description: "Validation errors" },
          500: { description: "Failed to create/update Terms and Conditions" },
        },
      },
    },

    // Hobby
    "/hobby": {
      get: {
        summary: "Get all hobbies (public)",
        tags: ["Hobby"],
        responses: {
          200: { description: "List of hobbies fetched successfully" },
          500: { description: "Failed to fetch hobbies" },
        },
      },
      post: {
        summary: "Create a new hobby",
        tags: ["Hobby"],
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  name: { type: "string", example: "Photography" },
                  description: { type: "string", example: "Capturing moments" },
                },
                required: ["name"],
              },
            },
          },
        },
        responses: {
          201: { description: "Hobby created successfully" },
          400: { description: "Validation error" },
          401: { description: "Unauthorized" },
        },
      },
    },

    "/hobby/{id}": {
      get: {
        summary: "Get hobby by ID",
        tags: ["Hobby"],
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          200: { description: "Hobby fetched successfully" },
          404: { description: "Hobby not found" },
        },
      },
      patch: {
        summary: "Update a hobby by ID",
        tags: ["Hobby"],
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  name: { type: "string" },
                  description: { type: "string" },
                },
              },
            },
          },
        },
        responses: {
          200: { description: "Hobby updated successfully" },
          400: { description: "Validation error" },
          401: { description: "Unauthorized" },
          404: { description: "Hobby not found" },
        },
      },
      delete: {
        summary: "Delete a hobby by ID",
        tags: ["Hobby"],
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          200: { description: "Hobby deleted successfully" },
          401: { description: "Unauthorized" },
          404: { description: "Hobby not found" },
        },
      },
    },

    "/hobby/me/list": {
      get: {
        summary: "Get hobbies of logged-in user",
        tags: ["Hobby"],
        security: [{ bearerAuth: [] }],
        responses: {
          200: { description: "User hobbies fetched successfully" },
          401: { description: "Unauthorized" },
          500: { description: "Failed to fetch user hobbies" },
        },
      },
    },

    "/hobby/me/add": {
      post: {
        summary: "Add a hobby to logged-in user",
        tags: ["Hobby"],
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  hobbyId: { type: "string", example: "abc123" },
                },
                required: ["hobbyId"],
              },
            },
          },
        },
        responses: {
          200: { description: "Hobby added to user successfully" },
          400: { description: "Validation error" },
          401: { description: "Unauthorized" },
        },
      },
    },

    "/hobby/me/remove": {
      post: {
        summary: "Remove a hobby from logged-in user",
        tags: ["Hobby"],
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  hobbyId: { type: "string", example: "abc123" },
                },
                required: ["hobbyId"],
              },
            },
          },
        },
        responses: {
          200: { description: "Hobby removed from user successfully" },
          400: { description: "Validation error" },
          401: { description: "Unauthorized" },
        },
      },
    },

    // Interest
    "/interest": {
      get: {
        summary: "Get all interests (public)",
        tags: ["Interest"],
        responses: {
          200: { description: "List of interests fetched successfully" },
          500: { description: "Failed to fetch interests" },
        },
      },
      post: {
        summary: "Create a new interest",
        tags: ["Interest"],
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  name: { type: "string", example: "Traveling" },
                  description: {
                    type: "string",
                    example: "Exploring new places",
                  },
                },
                required: ["name"],
              },
            },
          },
        },
        responses: {
          201: { description: "Interest created successfully" },
          400: { description: "Validation error" },
          401: { description: "Unauthorized" },
        },
      },
    },

    "/interest/{id}": {
      get: {
        summary: "Get interest by ID",
        tags: ["Interest"],
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          200: { description: "Interest fetched successfully" },
          404: { description: "Interest not found" },
        },
      },
      patch: {
        summary: "Update an interest by ID",
        tags: ["Interest"],
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  name: { type: "string" },
                  description: { type: "string" },
                },
              },
            },
          },
        },
        responses: {
          200: { description: "Interest updated successfully" },
          400: { description: "Validation error" },
          401: { description: "Unauthorized" },
          404: { description: "Interest not found" },
        },
      },
      delete: {
        summary: "Delete an interest by ID",
        tags: ["Interest"],
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          200: { description: "Interest deleted successfully" },
          401: { description: "Unauthorized" },
          404: { description: "Interest not found" },
        },
      },
    },

    "/interest/me/list": {
      get: {
        summary: "Get interests of logged-in user",
        tags: ["Interest"],
        security: [{ bearerAuth: [] }],
        responses: {
          200: { description: "User interests fetched successfully" },
          401: { description: "Unauthorized" },
          500: { description: "Failed to fetch user interests" },
        },
      },
    },

    "/interest/me/add": {
      post: {
        summary: "Add an interest to logged-in user",
        tags: ["Interest"],
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  interestId: { type: "string", example: "xyz789" },
                },
                required: ["interestId"],
              },
            },
          },
        },
        responses: {
          200: { description: "Interest added to user successfully" },
          400: { description: "Validation error" },
          401: { description: "Unauthorized" },
        },
      },
    },

    "/interest/me/remove": {
      post: {
        summary: "Remove an interest from logged-in user",
        tags: ["Interest"],
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  interestId: { type: "string", example: "xyz789" },
                },
                required: ["interestId"],
              },
            },
          },
        },
        responses: {
          200: { description: "Interest removed from user successfully" },
          400: { description: "Validation error" },
          401: { description: "Unauthorized" },
        },
      },
    },

    // Social Activity
    "/social-activity": {
      get: {
        summary: "Get all social activities (public)",
        tags: ["Social Activity"],
        responses: {
          200: {
            description: "List of social activities fetched successfully",
          },
          500: { description: "Failed to fetch social activities" },
        },
      },
      post: {
        summary: "Create a new social activity",
        tags: ["Social Activity"],
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  name: { type: "string", example: "Music & Concerts" },
                  section: {
                    type: "string",
                    enum: [
                      "Welcome",
                      "Matches",
                      "Updates",
                      "Chats",
                      "Profile",
                      "Explore",
                      "Forecast",
                      "CosmicForecast",
                    ],
                    example: "Explore",
                  },
                },
                required: ["name"],
              },
            },
          },
        },
        responses: {
          201: { description: "Social activity created successfully" },
          400: { description: "Invalid input or activity already exists" },
          401: { description: "Unauthorized" },
          500: { description: "Failed to create social activity" },
        },
      },
      delete: {
        summary: "Delete all social activities",
        tags: ["Social Activity"],
        security: [{ bearerAuth: [] }],
        responses: {
          200: { description: "All social activities deleted successfully" },
          401: { description: "Unauthorized" },
          500: { description: "Failed to delete social activities" },
        },
      },
    },

    "/social-activity/{id}": {
      get: {
        summary: "Get a social activity by ID",
        tags: ["Social Activity"],
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          200: { description: "Social activity fetched successfully" },
          404: { description: "Social activity not found" },
        },
      },
      put: {
        summary: "Update a social activity by ID",
        tags: ["Social Activity"],
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  name: { type: "string", example: "Updated Activity Name" },
                  section: {
                    type: "string",
                    enum: [
                      "Welcome",
                      "Matches",
                      "Updates",
                      "Chats",
                      "Profile",
                      "Explore",
                      "Forecast",
                      "CosmicForecast",
                    ],
                    example: "Matches",
                  },
                },
              },
            },
          },
        },
        responses: {
          200: { description: "Social activity updated successfully" },
          400: { description: "Invalid input" },
          401: { description: "Unauthorized" },
          404: { description: "Social activity not found" },
          500: { description: "Failed to update social activity" },
        },
      },
      delete: {
        summary: "Delete a social activity by ID",
        tags: ["Social Activity"],
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          200: { description: "Social activity deleted successfully" },
          401: { description: "Unauthorized" },
          404: { description: "Social activity not found" },
        },
      },
    },

    // Update
    "/updates": {
      get: {
        summary: "Get all updates (public)",
        tags: ["Updates"],
        responses: {
          200: {
            description: "Updates fetched successfully",
            content: {
              "application/json": {
                schema: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      id: { type: "string" },
                      frequency: { type: "string" },
                      title: { type: "string" },
                      content: { type: "string" },
                      createdAt: { type: "string", format: "date-time" },
                      user: {
                        type: "object",
                        properties: {
                          id: { type: "string" },
                          fullName: { type: "string" },
                        },
                      },
                      breakdowns: {
                        type: "array",
                        items: {
                          type: "object",
                          properties: {
                            id: { type: "string" },
                            category: { type: "string" },
                            description: { type: "string" },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          500: { description: "Failed to fetch updates" },
        },
      },
      post: {
        summary: "Create a new update (protected)",
        tags: ["Updates"],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  frequency: { type: "string" },
                  title: { type: "string" },
                  content: { type: "string" },
                  breakdowns: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        category: { type: "string" },
                        description: { type: "string" },
                      },
                    },
                  },
                },
                required: ["frequency", "title", "content"],
              },
            },
          },
        },
        responses: {
          200: { description: "Update created successfully" },
          400: { description: "Validation error" },
          500: { description: "Failed to create update" },
        },
      },
    },
    "/updates/me": {
      get: {
        summary: "Get current user's updates (protected)",
        tags: ["Updates"],
        responses: {
          200: { description: "Your updates fetched successfully" },
          500: { description: "Failed to fetch updates" },
        },
      },
    },
    "/updates/{id}": {
      patch: {
        summary: "Update an existing update (protected)",
        tags: ["Updates"],
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  frequency: { type: "string" },
                  title: { type: "string" },
                  content: { type: "string" },
                  breakdowns: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        category: { type: "string" },
                        description: { type: "string" },
                      },
                    },
                  },
                },
              },
            },
          },
        },
        responses: {
          200: { description: "Update updated successfully" },
          404: { description: "Update not found" },
          400: { description: "Validation error or unauthorized" },
          500: { description: "Failed to update update" },
        },
      },
      delete: {
        summary: "Delete an update (protected)",
        tags: ["Updates"],
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          200: { description: "Update deleted successfully" },
          404: { description: "Update not found" },
          400: { description: "Unauthorized" },
          500: { description: "Failed to delete update" },
        },
      },
    },

    // Subscription Plan
    "/subscription-plan": {
      get: {
        summary: "Get subscription plans",
        tags: ["Subscription Plan"],
        responses: { 200: { description: "Plan list" } },
      },
    },
  },
};

export const setupSwagger = (app) => {
  app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerSpec));
};

export default swaggerSpec;
