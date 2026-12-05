import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";
import { useToast } from "../components/Toast";

/** Every screen re-checks the server this often, so a lot listed or an order placed on one laptop
 * shows up on every other open screen without a reload. Polling pauses while a tab is hidden. */
export const LIVE = 5000;

/** GET with caching and live refresh. Pass null to skip; pass false to turn refresh off. */
export function useGet<T = any>(url: string | null, refetchInterval: number | false = LIVE) {
  return useQuery<T>({
    queryKey: [url],
    queryFn: () => api.get<T>(url as string),
    enabled: !!url,
    refetchInterval,
  });
}

/** A server action. On success every cached query is refreshed, because the
 * database (not the browser) is the source of truth for stock and status. */
export function useAction<V = void, R = any>(
  fn: (vars: V) => Promise<R>,
  opts: { success?: string | ((r: R) => string); onSuccess?: (r: R) => void } = {},
) {
  const qc = useQueryClient();
  const toast = useToast();
  return useMutation<R, Error, V>({
    mutationFn: fn,
    onSuccess: (r) => {
      qc.invalidateQueries();
      if (opts.success) toast("success", typeof opts.success === "function" ? opts.success(r) : opts.success);
      opts.onSuccess?.(r);
    },
    onError: (e) => toast("error", e.message),
  });
}
