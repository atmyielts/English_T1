import type { CertificateFormat } from '../certificate.ts';

// The national Mathematics certificate. Task count, types, time and content areas
// come from the agency's specification. The score scale and grade limits are still
// reported only by prep sites, so check them before publishing.
export const UZ_MATH_CERTIFICATE_2026: CertificateFormat = {
  code: 'uz-certificate-math',
  version: '2026.1',
  status: 'draft',
  subject: 'math',
  source_url: 'https://api-portal.gov.uz/uploads/165/2025/04/28/09b16d41-dca4-4d1d-2ba1-9c053525b9cf_media_.pdf',
  checked_at: '2026-12-27',
  sources: [
    {
      url: 'https://api-portal.gov.uz/uploads/165/2025/04/28/09b16d41-dca4-4d1d-2ba1-9c053525b9cf_media_.pdf',
      kind: 'official',
      note: 'The agency’s specification, linked from gov.uz/oz/uzbmb/sections/view/49468. 45 tasks in 150 minutes: 32 closed with one answer, 3 matching, 10 open with parts a and b. Tasks by area: numbers 2, algebraic transformations 11, equations and inequalities 8, functions 3, analysis 4, geometry 14, sets, data and probability 3.',
    },
    {
      url: 'https://gov.uz/oz/uzbmb/sections/view/49500',
      kind: 'official',
      note: 'The agency’s sample tests, updated 18 November 2026. The closed tasks have four options.',
    },
    {
      url: 'https://testmakon.uz/milliy-sertifikat/matematika/',
      kind: 'secondary',
      note: 'Rasch model on a 75-point scale, grade bands, 3-year validity, conversion to admission points, no calculator.',
    },
    {
      url: 'https://5ball.uz/matematika-sertifikat/',
      kind: 'secondary',
      note: 'Mock format of 45 tasks in 150 minutes; same grade bands.',
    },
  ],
  tasks: 45,
  duration_minutes: 150,
  scale_max: 75,
  validity_years: 3,
  grades: [
    { grade: 'A+', min_score: 70 },
    { grade: 'A', min_score: 65 },
    { grade: 'B+', min_score: 60 },
    { grade: 'B', min_score: 55 },
    { grade: 'C+', min_score: 50 },
    { grade: 'C', min_score: 46 },
  ],
  admission_points: {
    compulsory_math: { 'A+': 11, A: 11, 'B+': 11, B: 11, 'C+': 11, C: 11 },
    specialised_1: { 'A+': 93, A: 93, 'B+': 85.8, B: 78.7, 'C+': 71.5, C: 65.8 },
    specialised_2: { 'A+': 63, A: 63, 'B+': 58.2, B: 53.3, 'C+': 48.5, C: 44.6 },
  },
  verify: [
    'score scale, grade limits and points per task (not in the specification)',
    'B+ in the first specialised subject (sources give 85.8 and 85.9)',
    'session dates',
  ],
};
