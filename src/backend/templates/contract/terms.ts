import type { AgreementTerms } from "../../../shared/types/contract.types.ts";

// Starting text for the agreement. The owner edits it on the Contracts page;
// the edited text is kept in settings. Have a lawyer check it before use.
// A blank line starts a new clause. The names in braces are filled in from the
// contract.
export const termsKey = "contract.terms";
export const termsFields = [
  "tenant",
  "landlord",
  "property",
  "room",
  "rent",
  "deposit",
  "due",
  "start",
  "end",
] as const;

export const defaultTerms: AgreementTerms = {
  en: `The Landlord rents {room} at {property} to the Tenant from {start} to {end}.

Rent is {rent} a month and is due {due}.

Electricity and water are charged at the rates in this agreement, using the meter readings, unless a fixed fee is shown.

The security deposit of {deposit} is held for the Tenant and is not rent. When the Tenant leaves, unpaid bills and the cost of damage beyond normal wear may be taken from it. The rest is returned to the Tenant.

The Tenant keeps the room clean and in good order, and reports damage or repairs needed to the Landlord without delay.

Only the people registered with the Landlord may live in the room. The Tenant may not rent the room to anyone else without the Landlord's written consent.

The Landlord gives reasonable notice before entering the room, except in an emergency.

A party who wishes to end this agreement before {end} gives the other party written notice at least 30 days ahead.

On leaving, the Tenant returns the keys, and both parties check the room and take the final meter readings together.`,
  km: `ម្ចាស់ផ្ទះជួល {room} នៅ {property} ទៅឱ្យអ្នកជួល ចាប់ពីថ្ងៃ {start} ដល់ {end}។

ថ្លៃជួលគឺ {rent} ក្នុងមួយខែ ហើយត្រូវបង់ {due}។

ថ្លៃអគ្គិសនី និងទឹក គិតតាមអត្រាក្នុងកិច្ចសន្យានេះ ដោយផ្អែកលើអំណាននាឡិកា លើកលែងតែមានកំណត់ថ្លៃថេរ។

ប្រាក់កក់ធានា {deposit} ត្រូវរក្សាទុកជំនួសអ្នកជួល ហើយមិនមែនជាថ្លៃជួលទេ។ ពេលអ្នកជួលចាកចេញ វិក្កយបត្រមិនទាន់បង់ និងថ្លៃខូចខាតលើសពីការប្រើប្រាស់ធម្មតា អាចកាត់ចេញពីប្រាក់កក់នេះ។ ប្រាក់នៅសល់ត្រូវប្រគល់ជូនអ្នកជួលវិញ។

អ្នកជួលត្រូវរក្សាបន្ទប់ឱ្យស្អាត និងល្អ ហើយជូនដំណឹងដល់ម្ចាស់ផ្ទះភ្លាមៗ អំពីការខូចខាត ឬការជួសជុលដែលត្រូវការ។

មានតែអ្នកដែលបានចុះឈ្មោះជាមួយម្ចាស់ផ្ទះប៉ុណ្ណោះ ទើបអាចស្នាក់នៅក្នុងបន្ទប់។ អ្នកជួលមិនអាចជួលបន្តទៅអ្នកដទៃ ដោយគ្មានការយល់ព្រមជាលាយលក្ខណ៍អក្សរពីម្ចាស់ផ្ទះឡើយ។

ម្ចាស់ផ្ទះត្រូវជូនដំណឹងជាមុនក្នុងរយៈពេលសមរម្យ មុនពេលចូលបន្ទប់ លើកលែងតែមានអាសន្ន។

ភាគីដែលចង់បញ្ចប់កិច្ចសន្យាមុនថ្ងៃ {end} ត្រូវជូនដំណឹងជាលាយលក្ខណ៍អក្សរដល់ភាគីម្ខាងទៀត យ៉ាងតិច 30 ថ្ងៃមុន។

ពេលចាកចេញ អ្នកជួលត្រូវប្រគល់សោវិញ ហើយភាគីទាំងពីរត្រូវពិនិត្យបន្ទប់ និងកត់ត្រាអំណាននាឡិកាចុងក្រោយជាមួយគ្នា។`,
};
