import bcrypt from "bcryptjs";
import env from "../config/env.js";

/**
 * Single place for password hashing so the cost factor is configured once (BCRYPT_ROUNDS).
 * bcryptjs is pure JavaScript, so cost is paid on the main thread: 11 is a good balance
 * (≈150ms on a modern server). Existing hashes keep working whatever cost they were created with.
 */
export const hashPassword = (plain) => bcrypt.hash(plain, env.BCRYPT_ROUNDS);
export const comparePassword = (plain, hash) => bcrypt.compare(plain, hash);

// Compared against when an account does not exist, so response time does not reveal it
export const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", env.BCRYPT_ROUNDS);
