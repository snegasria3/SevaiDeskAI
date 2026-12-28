import { useEffect, useState } from "react";
import { api, type OfficialService } from "./api";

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
