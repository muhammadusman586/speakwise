export const TIME_ZONE_COOKIE = "time-zone";

function isTimeZone(name: string | null | undefined): name is string {
  if (!name || !/^[a-z]/i.test(name)) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: name });
    return true;
  } catch {
    return false;
  }
}

export const pickTimeZone = (...names: (string | null | undefined)[]) => names.find(isTimeZone) ?? "UTC";

export function greeting(timeZone: string, now = new Date()) {
  const h = Number(new Intl.DateTimeFormat("en", { hour: "numeric", hourCycle: "h23", timeZone }).format(now));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}
