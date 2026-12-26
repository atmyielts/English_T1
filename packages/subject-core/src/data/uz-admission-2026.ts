import type { ExamFormat } from '../format.ts';

// The national university admission test for the 2026/2027 campaign.
// Time, answer options and the calculator ban come from the regulation on lex.uz.
// Question counts and points are still known only from press reports of the
// ministry's order. Before publishing, find that order and fill source_url,
// checked_by, effective_from and the wrong-answer rule.
export const UZ_ADMISSION_2026: ExamFormat = {
  exam_code: 'uz-admission',
  version: '2026.1',
  status: 'draft',
  names: {
    uz: 'Oliy ta’limga kirish test sinovi',
    ru: 'Вступительное тестирование в вузы',
    en: 'National university admission test',
  },
  effective_from: null,
  source_url: null,
  checked_at: '2026-12-27',
  checked_by: null,
  sources: [
    {
      url: 'https://lex.uz/docs/-3646570',
      kind: 'official',
      note: 'Cabinet resolution 261 (3 April 2018, as amended), regulation on bachelor entrance tests. Clause 6: July and August, two shifts, 08:00 and 15:00. Clause 9: subjects, points and question counts are published at least 6 months before. Clause 11: 1 hour for every 30 questions, filling the answer sheet included. Clause 49: four options. Clause 50: one answer; an empty, double or badly filled mark gets no points. Clause 52: bringing a calculator, phone or book means removal from the test.',
    },
    {
      url: 'https://lex.uz/docs/-7726569',
      kind: 'official',
      note: 'Cabinet resolution 578 (13 September 2025), admission regulation. Clause 45: a national certificate in a compulsory subject gives full points for it; for a specialised subject, B+ to C gives points in proportion to the certificate.',
    },
    {
      url: 'https://www.spot.uz/oz/2026/03/17/admission2026',
      kind: 'secondary',
      note: 'Reports the ministry press service, 17 March 2026: 5 subjects, 90 questions, 189 points; assessment rules unchanged from the previous year.',
    },
    {
      url: 'https://infoedu.uz/test-sinovi-topshiriladigan-fanlar-boyicha-mezonlar-tasdiqlandi',
      kind: 'secondary',
      note: '1.1 points per compulsory-subject question (2024/2025 rules).',
    },
  ],
  duration_minutes: 180,
  sections: [
    {
      id: 'compulsory_native',
      names: { uz: 'Ona tili (majburiy)', ru: 'Родной язык (обязательный)', en: 'Native language (compulsory)' },
      subject: 'native_language',
      block: 'compulsory',
      questions: 10,
      points_per_question: 1.1,
      item_types: ['single_choice'],
    },
    {
      id: 'compulsory_math',
      names: { uz: 'Matematika (majburiy)', ru: 'Математика (обязательный)', en: 'Mathematics (compulsory)' },
      subject: 'math',
      block: 'compulsory',
      questions: 10,
      points_per_question: 1.1,
      item_types: ['single_choice'],
    },
    {
      id: 'compulsory_history',
      names: { uz: 'O‘zbekiston tarixi (majburiy)', ru: 'История Узбекистана (обязательный)', en: 'History of Uzbekistan (compulsory)' },
      subject: 'history_uz',
      block: 'compulsory',
      questions: 10,
      points_per_question: 1.1,
      item_types: ['single_choice'],
    },
    {
      id: 'specialised_1',
      names: { uz: '1-mutaxassislik fani', ru: 'Первый профильный предмет', en: 'First specialised subject' },
      subject: 'by_programme',
      block: 'specialised',
      questions: 30,
      points_per_question: 3.1,
      item_types: ['single_choice'],
    },
    {
      id: 'specialised_2',
      names: { uz: '2-mutaxassislik fani', ru: 'Второй профильный предмет', en: 'Second specialised subject' },
      subject: 'by_programme',
      block: 'specialised',
      questions: 30,
      points_per_question: 2.1,
      item_types: ['single_choice'],
    },
  ],
  scoring: { max_score: 189, wrong_answer_penalty: null },
  delivery: { calculator: false, navigation: null },
  verify: [
    'the ministry order with question counts and points (uzbmb.uz did not open on 2026-12-27)',
    'wrong-answer rule: the regulation mentions no deduction, but does not rule one out in words',
    'question counts and points for 2027/2028, due at least 6 months before the tests',
  ],
};
