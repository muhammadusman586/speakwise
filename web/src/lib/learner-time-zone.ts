import "server-only";
import { cookies, headers } from "next/headers";
import { pickTimeZone, TIME_ZONE_COOKIE } from "./time-zone";

export async function learnerTimeZone() {
  const [jar, sent] = await Promise.all([cookies(), headers()]);
  return pickTimeZone(jar.get(TIME_ZONE_COOKIE)?.value, sent.get("x-vercel-ip-timezone"));
}
