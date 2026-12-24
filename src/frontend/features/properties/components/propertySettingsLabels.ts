export const sections: Record<number, string> = {
  1: "propRequiredInfo",
  2: "propLocation",
  3: "propFormContacts",
  4: "propUtilityRates",
  5: "propStandardFees",
  6: "propBankInfo",
  7: "propAmenities",
  8: "propHouseRules",
};

const fees = ["trashFee", "wifiFee", "motorbikeFee", "carFee", "commonFee"];

/** Instruction placeholders, never sample data. */
export const placeholderKeys: Record<string, string> = {
  ...Object.fromEntries(
    [
      "name",
      "nameKm",
      "floors",
      "address",
      "district",
      "province",
      "country",
      "commune",
      "postalCode",
      "ownerName",
      "ownerPhone",
      "ownerEmail",
      "managerName",
      "managerPhone",
      "managerEmail",
      "houseRules",
    ].map((k) => [k, "propPh_" + k]),
  ),
  ...Object.fromEntries(
    [
      "electricityRate",
      "waterRate",
      "dueDay",
      "depositMonths",
      "bankName",
      "accountName",
      "accountNumber",
    ].map((k) => ["billing." + k, "propPh_" + k]),
  ),
  ...Object.fromEntries(fees.map((k) => ["billing." + k, "propPh_fee"])),
};
