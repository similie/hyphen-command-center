/** Values that were printed in a README or in the code, so anyone knows them. */
const PUBLISHED = [
  "replace_with_strong_secret",
  "MySuperSecret",
  "your-session-secret",
  "your_jwt_secret",
];

/**
 * Signs the sessions. Whoever knows it can sign in as anyone, so there is no
 * default.
 */
export const sessionSecret = () => {
  const secret = process.env.JWT_CLIENT_SECRET;
  if (!secret?.trim()) {
    throw new Error(
      "JWT_CLIENT_SECRET is missing. Set it to the same long random value here and in the API service.",
    );
  }
  return secret;
};

/** Browsers only keep a Secure cookie, or remove one, over https. */
export const secureCookies = () =>
  process.env.NODE_ENV === "production" && process.env.SECURE_HOST === "true";

/** Stops the app from starting without the settings that keep it safe. */
export const checkSettings = () => {
  if (PUBLISHED.includes(sessionSecret())) {
    console.warn(
      "⚠️  JWT_CLIENT_SECRET is an example that anyone can read. Replace it here and in the API service. Everyone signs in again once.",
    );
  }
};
