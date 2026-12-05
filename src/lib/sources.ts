/**
 * The sources behind every number on the site (docs/SOURCES.md, approved in v3 step 1). The Problem section, the
 * comparison and /investors cite these by id, so a source is named and linked the same way everywhere. Each
 * footnote prints `name` as the link and `rest` after it. No imports, so node can test it as it is.
 */
export type Source = { name: string; href: string; rest: string };

export const SOURCES = {
  hcci: {
    name: 'Health Care Cost Institute',
    href: 'https://healthcostinstitute.org/all-hcci-reports/urgent-care-spending-increased-by-50-over-5-years-driven-by-higher-use/',
    rest: ', 2022 prices, published January 2026.',
  },
  ray: {
    name: 'Ray et al., American Journal of Managed Care',
    href: 'https://www.ajmc.com/view/opportunity-costs-of-ambulatory-medical-care-in-the-united-states',
    rest: ', 2015. Data from 2003 to 2010.',
  },
  kffCost: {
    name: 'KFF Survey of Health Access and Caregiving',
    href: 'https://www.kff.org/health-costs/americans-challenges-with-health-care-costs/',
    rest: ', May 2026.',
  },
  census: {
    name: 'U.S. Census Bureau, Health Insurance Coverage in the United States: 2025',
    href: 'https://www2.census.gov/library/publications/2026/demo/p60-291.pdf',
    rest: ', September 2026.',
  },
  aspe: {
    name: 'ASPE (HHS), Health Insurance Coverage and Access to Care Among Young Adults, Ages 19 to 25',
    href: 'https://www.aspe.hhs.gov/reports/health-insurance-coverage-access-care-among-young-adults-ages-19-25',
    rest: ', October 2024. Data from 2023.',
  },
  censusPop: {
    name: 'U.S. Census Bureau, Vintage 2025 Population Estimates',
    href: 'https://www.census.gov/newsroom/press-releases/2026/vintage-2025-pop-estimates.html',
    rest: ', June 2026. People on July 1, 2025.',
  },
  pew: {
    name: 'Pew Research Center, Mobile Fact Sheet',
    href: 'https://www.pewresearch.org/internet/fact-sheet/mobile/',
    rest: ', survey from January to June 2026.',
  },
  kffAi: {
    name: 'KFF Tracking Poll on Health Information and Trust',
    href: 'https://www.kff.org/public-opinion/kff-tracking-poll-on-health-information-and-trust-use-of-ai-for-health-information-and-advice/',
    rest: ', March 2026.',
  },
  jmir: {
    name: 'Chandrasekaran et al., Journal of Medical Internet Research',
    href: 'https://www.jmir.org/2025/1/e63879',
    rest: ', 2025. Data from 2022.',
  },
} as const satisfies Record<string, Source>;

export type SourceId = keyof typeof SOURCES;
