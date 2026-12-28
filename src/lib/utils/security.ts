export const APPLICATION_ROUTING = () => {
  return {
    ERRORS: {
      400: "/error/400",
      401: "/error/401",
      403: "/error/403",
      404: "/error/404",
      500: "/error/500",
    },
    USERS: {
      signin: "/signin",
      password: "/password",
      tap: "/api/v1/users/tap",
    },
    ACCOUNTS: {
      forgotPassword: "/account/forgot-password",
      otp: "/account/otp",
      signup: "/account/signup",
      afterSignup: "/",
    },
  };
};

export const isPhone = (value: string) => {
  const phoneRegex = /^\+?[1-9]\d{1,14}$/; // E.164 format
  return phoneRegex.test(value);
};

export const isEmail = (value: string) => {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(value);
};

/** A new install's admin has this address until they fill in their own. */
export const FIRST_ADMIN_EMAIL = "not-an-email@similie.org";

export const MIN_PASSWORD_LENGTH = 8;

export const isPassword = (value: unknown): value is string =>
  typeof value === "string" && value.length >= MIN_PASSWORD_LENGTH;

export const otpValueGen = (exponent: number = 5) => {
  const lowest = Math.pow(10, exponent - 1);
  const count = 9 * lowest;
  // Values past the last full round would make low codes a bit more likely.
  const usable = Math.floor(2 ** 32 / count) * count;
  const random = new Uint32Array(1);
  do {
    crypto.getRandomValues(random);
  } while (random[0] >= usable);
  return String(lowest + (random[0] % count));
};
