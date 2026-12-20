import "server-only";

export interface ShippingEstimateDto {
  pincode: string;
  serviceable: boolean;
  regionLabel: string;
  estimatedDaysMin: number;
  estimatedDaysMax: number;
  estimatedDeliveryDate: string;
  courierName: string;
  shippingFeePaise: number;
  codEligible: boolean;
  note: string;
}

const METRO_PREFIXES = new Map<string, string>([
  ["110", "Delhi NCR"],
  ["122", "Gurugram"],
  ["201", "Noida"],
  ["400", "Mumbai"],
  ["411", "Pune"],
  ["500", "Hyderabad"],
  ["600", "Chennai"],
  ["700", "Kolkata"],
  ["380", "Ahmedabad"],
  ["682", "Kochi"],
]);

function addBusinessDays(start: Date, businessDays: number): Date {
  const result = new Date(start);
  let remaining = businessDays;
  while (remaining > 0) {
    result.setDate(result.getDate() + 1);
    const day = result.getDay();
    if (day !== 0 && day !== 6) {
      remaining -= 1;
    }
  }
  return result;
}

export function estimateDeliveryByPincode(pincode: string): ShippingEstimateDto {
  const prefix3 = pincode.slice(0, 3);
  const now = new Date();

  let regionLabel = "India Priority Network";
  let minDays = 4;
  let maxDays = 6;
  let courierName = "Blue Dart Insured Priority";

  if (prefix3 === "560") {
    regionLabel = "Bengaluru Dispatch Hub";
    minDays = 1;
    maxDays = 2;
    courierName = "Horology House White-Glove Courier";
  } else if (METRO_PREFIXES.has(prefix3)) {
    regionLabel = METRO_PREFIXES.get(prefix3) ?? "Metro City";
    minDays = 2;
    maxDays = 4;
    courierName = "Blue Dart Apex Insured";
  } else if (["56", "57", "58", "59", "62", "64", "51", "52", "53"].includes(pincode.slice(0, 2))) {
    regionLabel = "South India Region";
    minDays = 3;
    maxDays = 5;
  }

  const targetDate = addBusinessDays(now, maxDays);
  const estimatedDeliveryDate = targetDate.toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });

  return {
    pincode,
    serviceable: true,
    regionLabel,
    estimatedDaysMin: minDays,
    estimatedDaysMax: maxDays,
    estimatedDeliveryDate,
    courierName,
    shippingFeePaise: 0,
    codEligible: !["79", "74"].includes(pincode.slice(0, 2)),
    note: "Tamper-evident packaging with full transit insurance and signature verification.",
  };
}
