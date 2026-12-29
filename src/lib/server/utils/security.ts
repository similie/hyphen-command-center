import bcrypt from "bcryptjs";
import { createHash } from "node:crypto";

/**
 * For the secret of a link. The database only has this, so nobody can read a
 * link out of it. Such a secret is long, so this may be quick to work out.
 */
export const hashOf = (secret: string) =>
  createHash("sha256").update(secret).digest("hex");

const SALT_ROUNDS = 10;
export const OPT_EXPIRE_IN_MINUTES = process.env.OPT_EXPIRE_IN_MINUTES
  ? +process.env.OPT_EXPIRE_IN_MINUTES
  : 5;
export const toHash = (value: string): Promise<string> => {
  return new Promise((resolve, reject) => {
    bcrypt.hash(value, SALT_ROUNDS, (err, hash) => {
      if (err || !hash) {
        return reject(err || "Hash generation failed");
      }
      resolve(hash);
    });
  });
};

export const compareHash = (hash: string, value: string): Promise<boolean> => {
  return new Promise((resolve, reject) => {
    bcrypt.compare(value, hash, function (err, result) {
      if (err) {
        return reject(err);
      }
      resolve(result || false);
    });
  });
};
