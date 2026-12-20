import "server-only";
import { BadRequestError } from "@/lib/errors";
import { normalizeIndianPhone } from "@/lib/phone";
import { createUserAddress, listUserAddresses } from "@/repositories/address.repository";
import type { AddressInput } from "@/validators/address.validator";

export interface AddressDto {
  id: string;
  label: string | null;
  fullName: string;
  phone: string;
  line1: string;
  line2: string | null;
  landmark: string | null;
  city: string;
  state: string;
  postalCode: string;
  countryCode: string;
  isDefault: boolean;
}

export async function getAddressesForUser(userId: string): Promise<AddressDto[]> {
  const rows = await listUserAddresses(userId);
  return rows.map((row) => ({
    id: row.id,
    label: row.label,
    fullName: row.fullName,
    phone: row.phone,
    line1: row.line1,
    line2: row.line2,
    landmark: row.landmark,
    city: row.city,
    state: row.state,
    postalCode: row.postalCode,
    countryCode: row.countryCode,
    isDefault: row.isDefault,
  }));
}

export async function saveAddressForUser(userId: string, input: AddressInput): Promise<AddressDto> {
  let normalizedPhone: string;
  try {
    normalizedPhone = normalizeIndianPhone(input.phone);
  } catch (error) {
    throw new BadRequestError(
      error instanceof Error ? error.message : "Invalid Indian mobile number.",
    );
  }

  const row = await createUserAddress(userId, {
    ...input,
    phone: normalizedPhone,
  });

  return {
    id: row.id,
    label: row.label,
    fullName: row.fullName,
    phone: row.phone,
    line1: row.line1,
    line2: row.line2,
    landmark: row.landmark,
    city: row.city,
    state: row.state,
    postalCode: row.postalCode,
    countryCode: row.countryCode,
    isDefault: row.isDefault,
  };
}
