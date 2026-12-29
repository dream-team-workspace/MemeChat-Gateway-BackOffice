import { queryOptions } from "@tanstack/react-query";

import { ataraxiaApi, ataraxiaKeys } from "../api/ataraxia.api";

export const ataraxiaHealthQueryOptions = queryOptions({
  queryKey: ataraxiaKeys.health,
  queryFn: ataraxiaApi.health,
});

export const ataraxiaAssetsQueryOptions = (filters: Parameters<typeof ataraxiaApi.assets>[0]) =>
  queryOptions({
    queryKey: [...ataraxiaKeys.assets, filters],
    queryFn: () => ataraxiaApi.assets(filters),
  });

export const ataraxiaReleasesQueryOptions = (filters: Parameters<typeof ataraxiaApi.releases>[0]) =>
  queryOptions({
    queryKey: [...ataraxiaKeys.releases, filters],
    queryFn: () => ataraxiaApi.releases(filters),
  });

export const ataraxiaOffersQueryOptions = (filters: Parameters<typeof ataraxiaApi.offers>[0]) =>
  queryOptions({
    queryKey: [...ataraxiaKeys.offers, filters],
    queryFn: () => ataraxiaApi.offers(filters),
  });

export const ataraxiaRevisionsQueryOptions = (cursor?: string) =>
  queryOptions({
    queryKey: [...ataraxiaKeys.revisions, cursor],
    queryFn: () => ataraxiaApi.revisions({ cursor }),
  });

export const ataraxiaCustomersQueryOptions = (filters: Parameters<typeof ataraxiaApi.customers>[0]) =>
  queryOptions({
    queryKey: [...ataraxiaKeys.customers, filters],
    queryFn: () => ataraxiaApi.customers(filters),
  });

export const ataraxiaLibraryQueryOptions = (id: string) =>
  queryOptions({
    queryKey: ataraxiaKeys.library(id),
    queryFn: () => ataraxiaApi.library(id),
  });

export const ataraxiaAuditQueryOptions = (cursor?: string) =>
  queryOptions({
    queryKey: [...ataraxiaKeys.audit, cursor],
    queryFn: () => ataraxiaApi.audit({ cursor }),
  });

export const ataraxiaSourcesQueryOptions = (cursor?: string) =>
  queryOptions({
    queryKey: [...ataraxiaKeys.sources, cursor],
    queryFn: () => ataraxiaApi.sources({ cursor }),
  });

export const ataraxiaBuildQueryOptions = (buildId: string) =>
  queryOptions({
    queryKey: ataraxiaKeys.build(buildId),
    queryFn: () => ataraxiaApi.build(buildId),
    enabled: buildId.length > 0,
    refetchInterval: (query) =>
      query.state.data?.status === "pending" ? 2_000 : false,
  });

export const ataraxiaSessionsQueryOptions = (accountId: string) =>
  queryOptions({
    queryKey: ataraxiaKeys.sessions(accountId),
    queryFn: () => ataraxiaApi.sessions(accountId, {}),
  });

export const ataraxiaAnalyticsQueryOptions =
  (filters: Parameters<typeof ataraxiaApi.analytics>[0]) =>
    queryOptions({
      queryKey: [...ataraxiaKeys.analytics, filters],
      queryFn: () => ataraxiaApi.analytics(filters),
    });
