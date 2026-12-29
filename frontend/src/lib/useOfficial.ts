import { useEffect, useState } from "react";
import { api, type OfficialService } from "./api";
import type { Service } from "./types";

/** What the official pages of a service say now. `failed` means they could not be asked. */
export function useOfficial(serviceId: string) {
  const [info, setInfo] = useState<OfficialService | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let current = true;
    setInfo(null);
    setFailed(false);
    api.officialService(serviceId).then(
      (i) => current && setInfo(i),
      () => current && setFailed(true),
    );
    return () => void (current = false);
  }, [serviceId]);
  return { info, failed };
}

/** What the official pages charge, in rupees. Empty when they do not say, or not at once. */
export async function feesOf(s: Service): Promise<number[]> {
  if (s.fees.length) return s.fees.map((f) => f.inr);
  const late = new Promise<null>((done) => setTimeout(done, 1_200, null));
  const info = await Promise.race([
    api.officialService(s.id).catch(() => null),
    late,
  ]);
  const amounts = (info?.rows ?? []).map(
    (r) => +r.service_charge + (+r.application_fee || 0),
  );
  return [...new Set(amounts.filter((n) => n > 0))];
}
