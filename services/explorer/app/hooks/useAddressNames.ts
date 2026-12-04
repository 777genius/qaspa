import { useQuery } from "@tanstack/react-query";
import { api } from "../api/http";

const addressAliases = (address: string): string[] => {
  if (!address) return [];
  if (address.startsWith("qs:") || address.startsWith("qstest:")) return [address];

  if (address.startsWith("kaspa:")) return [address, "qaspa:" + address.slice("kaspa:".length)];
  if (address.startsWith("kaspatest:")) return [address, "qaspatest:" + address.slice("kaspatest:".length)];
  if (address.startsWith("kaspasim:")) return [address, "qaspasim:" + address.slice("kaspasim:".length)];
  if (address.startsWith("kaspadev:")) return [address, "qaspadev:" + address.slice("kaspadev:".length)];

  if (address.startsWith("qaspa:")) return [address, "kaspa:" + address.slice("qaspa:".length)];
  if (address.startsWith("qaspatest:")) return [address, "kaspatest:" + address.slice("qaspatest:".length)];
  if (address.startsWith("qaspasim:")) return [address, "kaspasim:" + address.slice("qaspasim:".length)];
  if (address.startsWith("qaspadev:")) return [address, "kaspadev:" + address.slice("qaspadev:".length)];

  return [address];
};

export const useAddressNames = () =>
  useQuery({
    queryKey: ["addressNames"],
    queryFn: async () => {
      const { data } = await api.get(`/addresses/names`);
      const names = Array.isArray(data) ? data : [];
      return names.reduce((result: Record<string, string>, item: AddressName) => {
        for (const alias of addressAliases(item.address)) {
          result[alias] = item.name;
        }
        return result;
      }, {});
    },
    staleTime: 5 * 60 * 1000, // Cache for 5 minutes to avoid unnecessary refetches
  });

export interface AddressName {
  address: string;
  name: string;
}
