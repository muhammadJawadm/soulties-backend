import Stripe from "stripe";
import env from "../config/env.js";

let client;
/** Lazily constructed so the app boots (and tests run) without Stripe credentials. */
export const getStripe = () => {
  if (!env.STRIPE_SECRET_KEY) return null;
  if (!client) client = new Stripe(env.STRIPE_SECRET_KEY);
  return client;
};
