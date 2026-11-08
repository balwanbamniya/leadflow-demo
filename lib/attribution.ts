/** Campaign parameters from the landing URL, passed through hidden fields so leads record where they came from. */
export function attributionFrom(
  searchParams: Record<string, string | string[] | undefined>,
) {
  const pick = (key: string) => {
    const value = searchParams[key];
    return typeof value === "string" ? value.slice(0, 100) : undefined;
  };
  return {
    utm_source: pick("utm_source") ?? pick("ref"),
    utm_medium: pick("utm_medium"),
    utm_campaign: pick("utm_campaign"),
  };
}
