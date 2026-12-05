import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";
import { useToast } from "../components/Toast";

/** Refresh interval for admin and dashboard lists, so changes made by other users show up without a reload. */
export const LIVE = 8000;

/** GET with caching. Pass null to skip. */
export function useGet<T = any>(url: string | null, refetchInterval?: number) {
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
