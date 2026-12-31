import type { ReactNode } from "react";
import { useTranslations } from "next-intl";

type ServiceItem = {
  title: string;
  description: string;
  icon: ReactNode;
};

const iconProps = {
  width: 24,
  height: 24,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "#D9AE55",
  strokeWidth: 1.6,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true as const,
  className: "shrink-0 mt-0.5",
};

const SERVICES: readonly ServiceItem[] = [
  {
    title: "Verified Properties",
    description: "Every listing is checked before it goes live.",
    icon: (
      <svg {...iconProps}>
        <path d="M12 3l7 3v5c0 5-3.1 8.6-7 10-3.9-1.4-7-5-7-10V6l7-3z" />
        <path d="M9 12l2 2 4-4" />
      </svg>
    ),
  },
  {
    title: "Secure Payments",
    description: "Pay rent and deposits safely.",
    icon: (
      <svg {...iconProps}>
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <path d="M3 10h18" />
        <path d="M7 15h4" />
      </svg>
    ),
  },
  {
    title: "24/7 Support",
    description: "Reach our team whenever you need help.",
    icon: (
      <svg {...iconProps}>
        <path d="M4 13v-1a8 8 0 0 1 16 0v1" />
        <rect x="3" y="13" width="4" height="6" rx="1.5" />
        <rect x="17" y="13" width="4" height="6" rx="1.5" />
        <path d="M17 19a3 3 0 0 1-3 2h-2" />
      </svg>
    ),
  },
  {
    title: "Easy Process",
    description: "Clear steps from viewing to signing.",
    icon: (
      <svg {...iconProps}>
        <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5z" />
        <path d="M14 3v5h5" />
        <path d="M9 13h6" />
        <path d="M9 17h4" />
      </svg>
    ),
  },
];

export function ServicesStrip({
  items,
}: {
  items?: readonly { title: string; description: string }[];
}) {
  const t = useTranslations();
  const displayed = SERVICES.map((service, index) => ({
    ...service,
    title: items?.[index]?.title ?? service.title,
    description: items?.[index]?.description ?? service.description,
  }));
  return (
    <section
      id="services"
      aria-label={t("smWhyChoose")}
      className="mx-auto max-w-[1120px] px-6 pb-14"
    >
      <div className="grid grid-cols-1 gap-7 rounded-[10px] bg-[#0B1A2E] px-7 py-8 @min-[40rem]:grid-cols-2 @min-[64rem]:grid-cols-4">
        {displayed.map((service) => (
          <div key={service.title} className="flex items-start gap-3.5">
            {service.icon}
            <div className="min-w-0">
              <h3 className="text-[15px] font-semibold leading-snug text-white">
                {service.title}
              </h3>
              <p className="mt-1 text-[13px] leading-relaxed text-[#C7D0DC]">
                {service.description}
              </p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
