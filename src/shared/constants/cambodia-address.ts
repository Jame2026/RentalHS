export type CambodiaAddressPart = {
  en: string;
  km: string;
};

export type CambodiaDistrict = CambodiaAddressPart & {
  villages?: CambodiaAddressPart[];
};

export type CambodiaProvince = CambodiaAddressPart & {
  districts: CambodiaDistrict[];
};

// All 25 Cambodian provinces and Phnom Penh capital, with districts/khans and
// common villages. Users can also type any custom village or district name.
export const cambodiaProvinces: CambodiaProvince[] = [
  {
    en: "Phnom Penh",
    km: "រាជធានីភ្នំពេញ",
    districts: [
      {
        en: "Sen Sok",
        km: "សែនសុខ",
        villages: [
          { en: "Phnom Penh Thmey", km: "ភ្នំពេញថ្មី" },
          { en: "Kraing Thnong", km: "ក្រាំងធ្នង់" },
          { en: "Teuk Thla", km: "ទឹកថ្លា" },
          { en: "Khmuonh", km: "ឃ្មួញ" },
          { en: "Ou Baek K'am", km: "អូរបែកក្អម" },
          { en: "Kouk Khleang", km: "គោកឃ្លាង" },
        ],
      },
      {
        en: "Toul Kork",
        km: "ទួលគោក",
        villages: [
          { en: "Boeung Kak 1", km: "បឹងកក់១" },
          { en: "Boeung Kak 2", km: "បឹងកក់២" },
          { en: "Teuk L'ak 1", km: "ទឹកល្អក់១" },
          { en: "Teuk L'ak 2", km: "ទឹកល្អក់២" },
          { en: "Teuk L'ak 3", km: "ទឹកល្អក់៣" },
          { en: "Phsar Depou", km: "ផ្សារដេប៉ូ" },
        ],
      },
      {
        en: "Chamkar Mon",
        km: "ចំការមន",
        villages: [
          { en: "Tonle Bassac", km: "ទន្លេបាសាក់" },
          { en: "Phsar Daeum Thkov", km: "ផ្សារដើមថ្កូវ" },
          { en: "Toul Tumpoung 1", km: "ទួលទំពូង១" },
          { en: "Toul Tumpoung 2", km: "ទួលទំពូង២" },
          { en: "Boeung Trabek", km: "បឹងត្របែក" },
        ],
      },
      {
        en: "Boeung Keng Kang",
        km: "បឹងកេងកង",
        villages: [
          { en: "Boeung Keng Kang 1", km: "បឹងកេងកង១" },
          { en: "Boeung Keng Kang 2", km: "បឹងកេងកង២" },
          { en: "Boeung Keng Kang 3", km: "បឹងកេងកង៣" },
          { en: "Olympic", km: "អូឡាំពិក" },
          { en: "Tumnob Tuek", km: "ទំនប់ទឹក" },
        ],
      },
      {
        en: "Daun Penh",
        km: "ដូនពេញ",
        villages: [
          { en: "Phsar Thmey", km: "ផ្សារថ្មី" },
          { en: "Phsar Kandal", km: "ផ្សារកណ្តាល" },
          { en: "Wat Phnom", km: "វត្តភ្នំ" },
          { en: "Srah Chak", km: "ស្រះចក" },
          { en: "Chaktomuk", km: "ចតុមុខ" },
        ],
      },
      {
        en: "Mean Chey",
        km: "មានជ័យ",
        villages: [
          { en: "Steung Mean Chey", km: "ស្ទឹងមានជ័យ" },
          { en: "Boeung Tumpun", km: "បឹងទំពុន" },
          { en: "Chak Angrae Leu", km: "ចាក់អង្រែលើ" },
          { en: "Chak Angrae Kraom", km: "ចាក់អង្រែក្រោម" },
        ],
      },
      {
        en: "Russey Keo",
        km: "ឫស្សីកែវ",
        villages: [
          { en: "Toul Sangkae", km: "ទួលសង្កែ" },
          { en: "Svay Pak", km: "ស្វាយប៉ាក" },
          { en: "Kilometer 6", km: "គីឡូម៉ែត្រលេខ៦" },
          { en: "Chrang Chamres", km: "ច្រាំងចំរេះ" },
        ],
      },
      {
        en: "Chbar Ampov",
        km: "ច្បារអំពៅ",
        villages: [
          { en: "Chbar Ampov 1", km: "ច្បារអំពៅ១" },
          { en: "Chbar Ampov 2", km: "ច្បារអំពៅ២" },
          { en: "Niroth", km: "និរោធ" },
          { en: "Preaek Pra", km: "ព្រែកប្រា" },
        ],
      },
      {
        en: "Por Senchey",
        km: "ពោធិ៍សែនជ័យ",
        villages: [
          { en: "Choam Chao", km: "ចោមចៅ" },
          { en: "Kakab", km: "កាកាប" },
          { en: "Trapeang Krasang", km: "ត្រពាំងក្រសាំង" },
          { en: "Samraong Kraom", km: "សំរោងក្រោម" },
        ],
      },
      {
        en: "Chroy Changvar",
        km: "ជ្រោយចង្វារ",
        villages: [
          { en: "Chroy Changvar", km: "ជ្រោយចង្វារ" },
          { en: "Preaek Leap", km: "ព្រែកលៀប" },
          { en: "Preaek Ta Sek", km: "ព្រែកតាសេក" },
        ],
      },
      { en: "Prampi Makara", km: "៧មករា" },
      { en: "Dangkao", km: "ដង្កោ" },
      { en: "Kamboul", km: "កំបូល" },
      { en: "Preaek Pnov", km: "ព្រែកព្នៅ" },
    ],
  },
  {
    en: "Kampong Thom",
    km: "កំពង់ធំ",
    districts: [
      {
        en: "Stueng Saen",
        km: "ស្ទឹងសែន",
        villages: [
          { en: "Prey Banlech", km: "ព្រៃបន្លិច" },
          { en: "Achar Leak", km: "អាចារ្យលាក់" },
          { en: "Kampong Thom", km: "កំពង់ធំ" },
          { en: "Kampong Roteh", km: "កំពង់រទេះ" },
        ],
      },
      { en: "Baray", km: "បារាយណ៍" },
      { en: "Santuk", km: "សន្ទុក" },
      { en: "Stoung", km: "ស្ទោង" },
      { en: "Kampong Svay", km: "កំពង់ស្វាយ" },
      { en: "Prasat Balangk", km: "ប្រាសាទបល្ល័ង្ក" },
      { en: "Prasat Sambour", km: "ប្រាសាទសំបូរ" },
      { en: "Sandan", km: "សណ្តាន់" },
      { en: "Taing Kouk", km: "តាំងគោក" },
    ],
  },
  {
    en: "Siem Reap",
    km: "សៀមរាប",
    districts: [
      {
        en: "Siem Reap",
        km: "សៀមរាប",
        villages: [
          { en: "Svay Dangkum", km: "ស្វាយដង្គំ" },
          { en: "Sala Kamreuk", km: "សាលាកំរើក" },
          { en: "Slor Kram", km: "ស្លក្រាម" },
          { en: "Kouk Chak", km: "គោកចក" },
        ],
      },
      { en: "Puok", km: "ពួក" },
      { en: "Prasat Bakong", km: "ប្រាសាទបាគង" },
      { en: "Soutr Nikom", km: "សូទ្រនិគម" },
      { en: "Angkor Thom", km: "អង្គរធំ" },
    ],
  },
  {
    en: "Battambang",
    km: "បាត់ដំបង",
    districts: [
      { en: "Battambang", km: "បាត់ដំបង" },
      { en: "Banan", km: "បាណន់" },
      { en: "Thma Koul", km: "ថ្មគោល" },
      { en: "Moung Ruessei", km: "មោងឫស្សី" },
      { en: "Sangkae", km: "សង្កែ" },
    ],
  },
  {
    en: "Kandal",
    km: "កណ្តាល",
    districts: [
      { en: "Ta Khmau", km: "តាខ្មៅ" },
      { en: "Kandal Stueng", km: "កណ្តាលស្ទឹង" },
      { en: "Angk Snuol", km: "អង្គស្នួល" },
      { en: "Kien Svay", km: "កៀនស្វាយ" },
      { en: "Mukh Kampul", km: "មុខកំពូល" },
      { en: "Ponhea Lueu", km: "ពញាឮ" },
    ],
  },
  {
    en: "Kampong Cham",
    km: "កំពង់ចាម",
    districts: [
      { en: "Kampong Cham", km: "កំពង់ចាម" },
      { en: "Batheay", km: "បាធាយ" },
      { en: "Chamkar Leu", km: "ចំការលើ" },
      { en: "Cheung Prey", km: "ជើងព្រៃ" },
      { en: "Prey Chhor", km: "ព្រៃឈរ" },
    ],
  },
  {
    en: "Preah Sihanouk",
    km: "ព្រះសីហនុ",
    districts: [
      { en: "Preah Sihanouk", km: "ព្រះសីហនុ" },
      { en: "Prey Nob", km: "ព្រៃនប់" },
      { en: "Stueng Hav", km: "ស្ទឹងហាវ" },
      { en: "Kampong Seila", km: "កំពង់សីលា" },
    ],
  },
  {
    en: "Kampot",
    km: "កំពត",
    districts: [
      { en: "Kampot", km: "កំពត" },
      { en: "Tuek Chhou", km: "ទឹកឈូ" },
      { en: "Chhuk", km: "ឈូក" },
      { en: "Kampong Trach", km: "កំពង់ត្រាច" },
    ],
  },
  {
    en: "Takeo",
    km: "តាកែវ",
    districts: [
      { en: "Doun Kaev", km: "ដូនកែវ" },
      { en: "Bati", km: "បាទី" },
      { en: "Samraong", km: "សំរោង" },
      { en: "Tram Kak", km: "ត្រាំកក់" },
    ],
  },
  {
    en: "Prey Veng",
    km: "ព្រៃវែង",
    districts: [
      { en: "Prey Veng", km: "ព្រៃវែង" },
      { en: "Peam Ro", km: "ពាមរក៍" },
      { en: "Ba Phnum", km: "បាភ្នំ" },
      { en: "Kamchay Mear", km: "កំចាយមារ" },
    ],
  },
  {
    en: "Svay Rieng",
    km: "ស្វាយរៀង",
    districts: [
      { en: "Svay Rieng", km: "ស្វាយរៀង" },
      { en: "Bavet", km: "បាវិត" },
      { en: "Svay Chrum", km: "ស្វាយជ្រំ" },
      { en: "Romeas Haek", km: "រមាសហែក" },
    ],
  },
  {
    en: "Banteay Meanchey",
    km: "បន្ទាយមានជ័យ",
    districts: [
      { en: "Serei Saophoan", km: "សិរីសោភ័ណ" },
      { en: "Poipet", km: "ប៉ោយប៉ែត" },
      { en: "Mongkol Borei", km: "មង្គលបូរី" },
      { en: "Thma Puok", km: "ថ្មពួក" },
    ],
  },
  {
    en: "Kampong Speu",
    km: "កំពង់ស្ពឺ",
    districts: [
      { en: "Chbar Mon", km: "ច្បារមន" },
      { en: "Samraong Tong", km: "សំរោងទង" },
      { en: "Odongk", km: "ឧដុង្គ" },
      { en: "Phnom Sruoch", km: "ភ្នំស្រួច" },
    ],
  },
  {
    en: "Kampong Chhnang",
    km: "កំពង់ឆ្នាំង",
    districts: [
      { en: "Kampong Chhnang", km: "កំពង់ឆ្នាំង" },
      { en: "Baribour", km: "បរិបូណ៌" },
      { en: "Rolea B'ier", km: "រលាប្អៀរ" },
      { en: "Tuek Phos", km: "ទឹកផុស" },
    ],
  },
  {
    en: "Pursat",
    km: "ពោធិ៍សាត់",
    districts: [
      { en: "Pursat", km: "ពោធិ៍សាត់" },
      { en: "Bakan", km: "បាកាន" },
      { en: "Krakor", km: "ក្រគរ" },
      { en: "Phnum Kravanh", km: "ភ្នំក្រវាញ" },
    ],
  },
  {
    en: "Kratie",
    km: "ក្រចេះ",
    districts: [
      { en: "Kratie", km: "ក្រចេះ" },
      { en: "Chhloung", km: "ឆ្លូង" },
      { en: "Snuol", km: "ស្នួល" },
    ],
  },
  {
    en: "Tboung Khmum",
    km: "ត្បូងឃ្មុំ",
    districts: [
      { en: "Suong", km: "សួង" },
      { en: "Tboung Khmum", km: "ត្បូងឃ្មុំ" },
      { en: "Memot", km: "មេមត់" },
    ],
  },
  {
    en: "Koh Kong",
    km: "កោះកុង",
    districts: [
      { en: "Khemara Phoumin", km: "ខេមរភូមិន្ទ" },
      { en: "Botum Sakor", km: "បូទុមសាគរ" },
      { en: "Srae Ambel", km: "ស្រែអំបិល" },
    ],
  },
  {
    en: "Kep",
    km: "កែប",
    districts: [
      { en: "Kep", km: "កែប" },
      { en: "Damnak Chang'aeur", km: "ដំណាក់ចង្អើរ" },
    ],
  },
  {
    en: "Pailin",
    km: "ប៉ៃលិន",
    districts: [
      { en: "Pailin", km: "ប៉ៃលិន" },
      { en: "Sala Krau", km: "សាលាក្រៅ" },
    ],
  },
  {
    en: "Preah Vihear",
    km: "ព្រះវិហារ",
    districts: [
      { en: "Preah Vihear", km: "ព្រះវិហារ" },
      { en: "Choam Ksant", km: "ជាំក្សាន្ត" },
      { en: "Rovieng", km: "រវៀង" },
    ],
  },
  {
    en: "Stung Treng",
    km: "ស្ទឹងត្រែង",
    districts: [
      { en: "Stung Treng", km: "ស្ទឹងត្រែង" },
      { en: "Sesan", km: "សេសាន" },
      { en: "Thala Barivat", km: "ថាឡាបរិវ៉ាត់" },
    ],
  },
  {
    en: "Ratanakiri",
    km: "រតនគិរី",
    districts: [
      { en: "Ban Lung", km: "បានលុង" },
      { en: "Ou Chum", km: "អូរជុំ" },
      { en: "Lumphat", km: "លំផាត់" },
    ],
  },
  {
    en: "Mondulkiri",
    km: "មណ្ឌលគិរី",
    districts: [
      { en: "Saen Monourom", km: "សែនមនោរម្យ" },
      { en: "Kaev Seima", km: "កែវសីមា" },
      { en: "Pechr Chenda", km: "ពេជ្រាដា" },
    ],
  },
  {
    en: "Oddar Meanchey",
    km: "ឧត្តរមានជ័យ",
    districts: [
      { en: "Samraong", km: "សំរោង" },
      { en: "Anlong Veaeng", km: "អន្លង់វែង" },
      { en: "Banteay Ampil", km: "បន្ទាយអំពិល" },
    ],
  },
];

export type StructuredCambodiaAddress = {
  houseNo: string;
  street: string;
  village: string;
  district: string;
  province: string;
};

// Reads a saved address back into its parts, named in the current language.
// Free text that formatCambodiaAddress did not write gives empty parts.
export function parseCambodiaAddress(
  address: string,
  language: "km" | "en",
): StructuredCambodiaAddress {
  const parts = { houseNo: "", street: "", village: "", district: "", province: "" };
  const text = address.trim();
  if (!text) return parts;

  if (/[\u1780-\u17FF]/.test(text)) {
    const province = cambodiaProvinces.find((p) => text.endsWith(p.km));
    const rest = province ? text.slice(0, -province.km.length).trim() : text;
    const match = rest.match(
      /^(?:ផ្ទះលេខ (.+?))?(?:(?:^| )ផ្លូវ (.+?))?(?:(?:^| )ភូមិ(.+?))?(?:(?:^| )ស្រុក\/ខណ្ឌ(.+?))?$/,
    );
    if (!match) return parts;
    const [, houseNo = "", street = "", village = "", district = ""] = match;
    Object.assign(parts, { houseNo, street, village, district });
    parts.province = province?.km ?? "";
  } else {
    const segments = text.split(",").map((segment) => segment.trim());
    const province = cambodiaProvinces.find((p) => p.en === segments.at(-1));
    if (province) {
      parts.province = province.en;
      segments.pop();
    }
    for (const segment of segments) {
      if (segment.startsWith("House ")) parts.houseNo = segment.slice(6);
      else if (segment.startsWith("St. ")) parts.street = segment.slice(4);
      else if (segment.startsWith("Village "))
        parts.village = segment.slice(8);
      else if (province && !parts.district) parts.district = segment;
      else return { ...parts, houseNo: "", street: "", village: "", province: "" };
    }
  }

  // The dropdowns only match names written in the current language.
  const same = (name: string) => (part: CambodiaAddressPart) =>
    part.en === name || part.km === name;
  const province = cambodiaProvinces.find(same(parts.province));
  const district = province?.districts.find(same(parts.district));
  const village = district?.villages?.find(same(parts.village));
  if (province) parts.province = province[language];
  if (district) parts.district = district[language];
  if (village) parts.village = village[language];
  return parts;
}

export function formatCambodiaAddress(
  parts: StructuredCambodiaAddress,
  language: "km" | "en",
): string {
  const house = parts.houseNo.trim();
  const street = parts.street.trim();
  const village = parts.village.trim();
  const district = parts.district.trim();
  const province = parts.province.trim();
  if (language === "km") {
    return [
      house ? `ផ្ទះលេខ ${house}` : "",
      street ? `ផ្លូវ ${street}` : "",
      village ? `ភូមិ${village}` : "",
      district ? `ស្រុក/ខណ្ឌ${district}` : "",
      province,
    ]
      .filter(Boolean)
      .join(" ");
  }
  return [
    house ? `House ${house}` : "",
    street ? `St. ${street}` : "",
    village ? `Village ${village}` : "",
    district,
    province,
  ]
    .filter(Boolean)
    .join(", ");
}
