import { useQuery } from "@tanstack/react-query";
import { getProfilePhotoUrl } from "@/lib/profilePhotos";

export function useProfilePhoto(reference?: string | null) {
  const { data } = useQuery({
    queryKey: ["private-profile-photo", reference],
    queryFn: () => getProfilePhotoUrl(reference),
    enabled: !!reference,
    staleTime: 120_000,
    refetchInterval: 240_000,
  });
  return data || undefined;
}