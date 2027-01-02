import { useMutation, useQueryClient, type QueryKey } from "@tanstack/react-query";

import type {
  AtaraxiaCreateBuildInput,
  AtaraxiaCustomerGrantInput,
  AtaraxiaCustomerLibrary,
  AtaraxiaSessionRevokeInput,
  AtaraxiaUpdateAssetInput,
  AtaraxiaUpdateOfferInput,
} from "@shared/admin-api";

import { ataraxiaApi, ataraxiaKeys } from "../api/ataraxia.api";

function useInvalidateAtaraxia(...keys: QueryKey[]) {
  const queryClient = useQueryClient();
  return () => Promise.all(
    [ataraxiaKeys.health, ataraxiaKeys.audit, ...keys].map(
      (queryKey) => queryClient.invalidateQueries({ queryKey }),
    ),
  );
}

export function useCreateAtaraxiaAsset() {
  const invalidate = useInvalidateAtaraxia(ataraxiaKeys.assets);
  return useMutation({ mutationFn: ataraxiaApi.createAsset, onSuccess: invalidate });
}

export function useUpdateAtaraxiaAsset(id: string) {
  const invalidate = useInvalidateAtaraxia(ataraxiaKeys.assets);
  return useMutation({
    mutationFn: (input: AtaraxiaUpdateAssetInput) => ataraxiaApi.updateAsset(id, input),
    onSuccess: invalidate,
  });
}

export function useWithdrawAtaraxiaAsset() {
  const invalidate = useInvalidateAtaraxia(ataraxiaKeys.assets);
  return useMutation({ mutationFn: ataraxiaApi.withdrawAsset, onSuccess: invalidate });
}

export function useUploadAtaraxiaPreview() {
  const invalidate = useInvalidateAtaraxia();
  return useMutation({ mutationFn: ataraxiaApi.uploadPreview, onSuccess: invalidate });
}

export function useUploadAtaraxiaRelease() {
  const invalidate = useInvalidateAtaraxia(ataraxiaKeys.releases, ataraxiaKeys.assets);
  return useMutation({ mutationFn: ataraxiaApi.uploadRelease, onSuccess: invalidate });
}

export function useVerifyAtaraxiaRelease() {
  const invalidate = useInvalidateAtaraxia();
  return useMutation({
    mutationFn: ({ assetId, contentVersion }: { assetId: string; contentVersion: number }) =>
      ataraxiaApi.verifyRelease(assetId, contentVersion),
    onSuccess: invalidate,
  });
}

export function useCreateAtaraxiaOffer() {
  const invalidate = useInvalidateAtaraxia(ataraxiaKeys.offers);
  return useMutation({ mutationFn: ataraxiaApi.createOffer, onSuccess: invalidate });
}

export function useUpdateAtaraxiaOffer(id: string) {
  const invalidate = useInvalidateAtaraxia(ataraxiaKeys.offers);
  return useMutation({
    mutationFn: (input: AtaraxiaUpdateOfferInput) => ataraxiaApi.updateOffer(id, input),
    onSuccess: invalidate,
  });
}

export function useDelistAtaraxiaOffer() {
  const invalidate = useInvalidateAtaraxia(ataraxiaKeys.offers);
  return useMutation({ mutationFn: ataraxiaApi.delistOffer, onSuccess: invalidate });
}

export function usePublishAtaraxia() {
  const invalidate = useInvalidateAtaraxia(ataraxiaKeys.revisions, ataraxiaKeys.libraries);
  return useMutation({ mutationFn: ataraxiaApi.publish, onSuccess: invalidate });
}

export function useRollbackAtaraxia() {
  const invalidate = useInvalidateAtaraxia(ataraxiaKeys.revisions, ataraxiaKeys.libraries);
  return useMutation({ mutationFn: ataraxiaApi.rollback, onSuccess: invalidate });
}

function useSaveLibrary(id: string) {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateAtaraxia(ataraxiaKeys.customers);
  return async (library: AtaraxiaCustomerLibrary) => {
    queryClient.setQueryData(ataraxiaKeys.library(id), library);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ataraxiaKeys.library(id) }),
      invalidate(),
    ]);
  };
}

export function useRefreshAtaraxiaLibrary(id: string) {
  const save = useSaveLibrary(id);
  return useMutation({ mutationFn: () => ataraxiaApi.refreshLibrary(id), onSuccess: save });
}

export function useChangeAtaraxiaGrant(id: string) {
  const save = useSaveLibrary(id);
  return useMutation({
    mutationFn: (input: AtaraxiaCustomerGrantInput) => ataraxiaApi.changeGrant(id, input),
    onSuccess: save,
  });
}

export function useStartAtaraxiaBuild() {
  const invalidate = useInvalidateAtaraxia(ataraxiaKeys.builds);
  return useMutation({
    mutationFn: ({ assetId, input }: { assetId: string; input: AtaraxiaCreateBuildInput }) =>
      ataraxiaApi.startBuild(assetId, input),
    onSuccess: invalidate,
  });
}

export function useRevokeAtaraxiaSession(accountId: string) {
  const invalidate = useInvalidateAtaraxia(ataraxiaKeys.sessions(accountId));
  return useMutation({
    mutationFn: ({ ref, input }: { ref: string; input: AtaraxiaSessionRevokeInput }) =>
      ataraxiaApi.revokeSession(ref, input),
    onSuccess: invalidate,
  });
}
