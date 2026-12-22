export type DiscoveryPageKey =
  | 'ielts'
  | 'ieltsMockTest'
  | 'ieltsWritingPractice'
  | 'toefl'
  | 'toeflPracticeTest'
  | 'sat'
  | 'digitalSatPracticeTest'
  | 'english'
  | 'noeos'
  | 'kleon';

export type DiscoveryPageFamily = 'ielts' | 'toefl' | 'sat' | 'english' | 'learning' | 'companies';
export type DiscoveryPageCategory = 'service' | 'intent';

export type DiscoveryLink = {
  label: string;
  href: string;
  description: string;
  external?: boolean;
};

export type DiscoveryHighlight = {
  value: string;
  label: string;
  detail: string;
};

export type DiscoveryFeature = {
  title: string;
  description: string;
};

export type DiscoveryFaq = {
  question: string;
  answer: string;
};

export type DiscoveryPageConfig = {
  key: DiscoveryPageKey;
  family: DiscoveryPageFamily;
  category: DiscoveryPageCategory;
  path: string;
  navLabel: string;
  cardLabel: string;
  cardTitle: string;
  cardDescription: string;
  seoTitle: string;
  seoDescription: string;
  keywords: string[];
  eyebrow: string;
  heroTitle: string;
  heroDescription: string;
  heroBullets: string[];
  primaryCta: DiscoveryLink;
  secondaryCta?: DiscoveryLink;
  highlights: DiscoveryHighlight[];
  features: DiscoveryFeature[];
  outcomes: string[];
  faq: DiscoveryFaq[];
  relatedLinks: DiscoveryLink[];
  appName: string;
  applicationCategory: string;
};

const pages: DiscoveryPageConfig[] = [
  {
    key: 'ielts',
    family: 'ielts',
    category: 'service',
    path: '/ielts',
    navLabel: 'IELTS',
    cardLabel: 'Core service',
    cardTitle: 'IELTS preparation platform',
    cardDescription: 'Timed mock exams, section practice, writing workflows, and connected IELTS guidance.',
    seoTitle: 'IELTS Preparation Platform | Mock Tests, Writing Practice, and Strategy | Schood',
    seoDescription:
      'Prepare for IELTS with realistic mock exams, skill-focused practice, writing workflows, and connected strategy inside Schood.',
    keywords: [
      'IELTS preparation platform',
      'IELTS mock test online',
      'IELTS writing practice',
      'IELTS simulator',
      'IELTS study platform',
    ],
    eyebrow: 'IELTS preparation',
    heroTitle: 'Train for IELTS with realistic pacing and connected support.',
    heroDescription:
      'Schood combines timed IELTS sessions, focused practice routes, and connected study resources so learners can prepare without jumping between disconnected tools.',
    heroBullets: [
      'Full-length and section-based IELTS practice in one workspace.',
      'Writing-friendly workflows that fit task-based preparation.',
      'A clean handoff into the IELTS Playbook for strategy and study planning.',
    ],
    primaryCta: {
      label: 'Open IELTS simulator',
      href: 'https://ielts.schood.online',
      description: 'Launch the IELTS simulator and start training inside the exam environment.',
      external: true,
    },
    secondaryCta: {
      label: 'Read the IELTS Playbook',
      href: 'https://playbook.ielts.schood.online',
      description: 'Use the strategy library for study plans, skill guides, and exam decision support.',
      external: true,
    },
    highlights: [
      { value: '4', label: 'core skills', detail: 'Listening, Reading, Writing, and Speaking preparation in one system.' },
      { value: 'Timed', label: 'exam pacing', detail: 'Practice under realistic time pressure instead of passive review.' },
      { value: 'Linked', label: 'study stack', detail: 'Use simulator work together with Playbook guidance and pricing paths.' },
    ],
    features: [
      {
        title: 'Real test rhythm',
        description: 'Sessions are designed to feel like exam work, so time management becomes part of your preparation.',
      },
      {
        title: 'Focused practice routes',
        description: 'Learners can isolate skills and sections instead of always committing to a full mock.',
      },
      {
        title: 'Strategy support',
        description: 'The IELTS Playbook gives you connected study plans, skill guides, and exam decision-making help.',
      },
    ],
    outcomes: [
      'Understand how your weakest skill affects your overall IELTS readiness.',
      'Practice full mocks when you need realism and sections when you need precision.',
      'Move from test exposure into actual study planning instead of guessing the next step.',
    ],
    faq: [
      {
        question: 'Who is this IELTS platform for?',
        answer: 'It is built for learners who want realistic IELTS practice, cleaner pacing habits, and a clearer bridge between practice and strategy.',
      },
      {
        question: 'Does Schood include full IELTS-style practice sessions?',
        answer: 'Yes. The simulator supports full exam flows and section-based work so you can train at the right level of intensity.',
      },
      {
        question: 'Can I use the platform with study guides?',
        answer: 'Yes. The IELTS Playbook is linked as a companion resource for structure, planning, and skill-specific strategy.',
      },
    ],
    relatedLinks: [
      {
        label: 'IELTS mock test page',
        href: '/ielts-mock-test',
        description: 'Timed IELTS mock exams and what to practise after each one.',
      },
      {
        label: 'IELTS writing practice page',
        href: '/ielts-writing-practice',
        description: 'IELTS writing practice by task, with a guide to scoring.',
      },
      {
        label: 'IELTS Playbook',
        href: 'https://playbook.ielts.schood.online',
        description: 'Use the companion library for strategy, study plans, and skill guides.',
        external: true,
      },
      {
        label: 'IELTS Practice',
        href: 'https://practice.ielts.schood.online',
        description: 'Daily adaptive drills for the question types that cost you the most marks.',
        external: true,
      },
      {
        label: 'IELTS Complete',
        href: '/pricing?product=ielts-complete',
        description: 'The simulator, Practice and Playbook Premium in one plan.',
      },
    ],
    appName: 'Schood IELTS Simulator',
    applicationCategory: 'EducationalApplication',
  },
  {
    key: 'ieltsMockTest',
    family: 'ielts',
    category: 'intent',
    path: '/ielts-mock-test',
    navLabel: 'IELTS mock tests',
    cardLabel: 'Mock tests',
    cardTitle: 'IELTS mock test online',
    cardDescription: 'Timed IELTS mock exams online, and what to practise after each one.',
    seoTitle: 'IELTS Mock Test Online | Timed Practice Exams | Schood',
    seoDescription:
      'Take IELTS mock tests online with realistic pacing, section structure, and a direct path into study planning on Schood.',
    keywords: [
      'IELTS mock test online',
      'IELTS practice exam',
      'timed IELTS mock test',
      'IELTS exam simulation',
      'IELTS full test practice',
    ],
    eyebrow: 'IELTS mock tests',
    heroTitle: 'Use mock tests when you need exam pressure, not just extra questions.',
    heroDescription:
      'Take realistic IELTS practice exams online and rehearse the timing, the focus and the move from one section to the next.',
    heroBullets: [
      'Practice under time limits that feel like real IELTS sessions.',
      'Move from full mocks into targeted follow-up practice when patterns appear.',
      'Pair mock-test exposure with strategy notes from the IELTS Playbook.',
    ],
    primaryCta: {
      label: 'Start IELTS mock practice',
      href: 'https://ielts.schood.online',
      description: 'Open the simulator and start a realistic IELTS practice session.',
      external: true,
    },
    secondaryCta: {
      label: 'See full IELTS platform',
      href: '/ielts',
      description: 'Open the broader IELTS service page for the full preparation workflow.',
    },
    highlights: [
      { value: 'Full', label: 'session flow', detail: 'Practice the pressure of a complete exam, not just isolated tasks.' },
      { value: 'Fast', label: 'follow-up', detail: 'Shift into section practice after a mock reveals the weak spot.' },
      { value: 'Clear', label: 'next step', detail: 'Use the result to guide what to study next instead of repeating blindly.' },
    ],
    features: [
      {
        title: 'Mock-first preparation',
        description: 'A good mock test shows where time, comprehension, or writing decisions break down under pressure.',
      },
      {
        title: 'Exam-like timing',
        description: 'Timed work helps learners separate true understanding from untimed confidence.',
      },
      {
        title: 'Connected review path',
        description: 'After the mock, learners can continue with targeted practice and Playbook guidance.',
      },
    ],
    outcomes: [
      'Stress-test pacing before the real exam.',
      'See whether your score problems are skill-based or timing-based.',
      'Use full-test practice without losing access to section-level follow-up work.',
    ],
    faq: [
      {
        question: 'Why use IELTS mock tests online?',
        answer: 'Online mock tests help learners rehearse time pressure, section transitions, and attention management in a more realistic way than static question banks.',
      },
      {
        question: 'Should I only do full mocks?',
        answer: 'No. Full mocks are best for realism. Targeted section practice is best for fixing specific weaknesses after a mock reveals them.',
      },
      {
        question: 'Can I combine mock tests with strategy guidance?',
        answer: 'Yes. Schood connects the simulator with the IELTS Playbook so practice can lead into concrete study actions.',
      },
    ],
    relatedLinks: [
      {
        label: 'IELTS preparation overview',
        href: '/ielts',
        description: 'Explore the full IELTS platform and service overview.',
      },
      {
        label: 'IELTS writing practice',
        href: '/ielts-writing-practice',
        description: 'Use the writing-focused page when Task 1 or Task 2 is the real bottleneck.',
      },
      {
        label: 'IELTS Playbook study plans',
        href: 'https://playbook.ielts.schood.online/study-plans',
        description: 'Open study plans after mock-test results show what needs attention.',
        external: true,
      },
    ],
    appName: 'Schood IELTS Mock Test Simulator',
    applicationCategory: 'EducationalApplication',
  },
  {
    key: 'ieltsWritingPractice',
    family: 'ielts',
    category: 'intent',
    path: '/ielts-writing-practice',
    navLabel: 'IELTS writing',
    cardLabel: 'Mock tests',
    cardTitle: 'IELTS writing practice',
    cardDescription: 'IELTS writing practice by task, with timing and a guide to scoring.',
    seoTitle: 'IELTS Writing Practice | Task-Based Writing Preparation | Schood',
    seoDescription:
      'Practice IELTS writing with task-based preparation, realistic workflows, and connected guidance for stronger exam execution on Schood.',
    keywords: [
      'IELTS writing practice',
      'IELTS task 1 practice',
      'IELTS task 2 practice',
      'IELTS writing preparation',
      'IELTS writing workflow',
    ],
    eyebrow: 'IELTS writing preparation',
    heroTitle: 'Build writing habits that survive the exam clock.',
    heroDescription:
      'IELTS writing improves when you practise real tasks with a clear structure and a clock. Schood puts the tasks, the timing and the writing guide together.',
    heroBullets: [
      'Prepare around task-based writing, not generic essay drills.',
      'Keep writing work connected to wider IELTS readiness.',
      'Use strategy content alongside the simulator when structure breaks down.',
    ],
    primaryCta: {
      label: 'Open IELTS practice',
      href: 'https://ielts.schood.online',
      description: 'Open the IELTS workspace and continue with writing-oriented preparation.',
      external: true,
    },
    secondaryCta: {
      label: 'Read the writing guide',
      href: 'https://playbook.ielts.schood.online/writing-master-guide',
      description: 'Use the writing guide for scoring logic, structure, and practical study direction.',
      external: true,
    },
    highlights: [
      { value: 'Task-based', label: 'practice flow', detail: 'Stay close to the exam demands instead of generic writing exercises.' },
      { value: 'Timed', label: 'writing rhythm', detail: 'Practice planning, drafting, and developing ideas under realistic pressure.' },
      { value: 'Connected', label: 'IELTS stack', detail: 'Writing work stays connected to your full IELTS preparation path.' },
    ],
    features: [
      {
        title: 'Closer to real writing demands',
        description: 'IELTS writing needs response control, structure, and timing. This path is designed around those constraints.',
      },
      {
        title: 'Useful companion guidance',
        description: 'The writing guide explains task response, development, and scoring patterns so practice is easier to interpret.',
      },
      {
        title: 'Fits into full IELTS prep',
        description: 'Writing can stay intense without isolating you from the rest of the exam workflow.',
      },
    ],
    outcomes: [
      'Spend less time guessing what "better writing" means in IELTS terms.',
      'Keep writing practice tied to exam structure and timing.',
      'Move between simulator work and skill guidance without losing momentum.',
    ],
    faq: [
      {
        question: 'Is this only for learners who struggle with writing?',
        answer: 'No. It is useful for any learner who wants a cleaner, more task-aware way to prepare for the writing section.',
      },
      {
        question: 'Can I use Schood for both Task 1 and Task 2 improvement?',
        answer: 'Yes. Practise both tasks in the IELTS workspace, and use the writing guide in the Playbook alongside them.',
      },
      {
        question: 'Why connect writing practice to the broader IELTS platform?',
        answer: 'Because writing performance often interacts with time pressure, study planning, and broader exam readiness. Schood keeps those connections visible.',
      },
    ],
    relatedLinks: [
      {
        label: 'IELTS preparation overview',
        href: '/ielts',
        description: 'Everything Schood has for IELTS.',
      },
      {
        label: 'IELTS mock tests',
        href: '/ielts-mock-test',
        description: 'Pair writing work with full mock-test exposure when you need realistic pressure.',
      },
      {
        label: 'IELTS writing master guide',
        href: 'https://playbook.ielts.schood.online/writing-master-guide',
        description: 'Read the companion writing guide on the IELTS Playbook.',
        external: true,
      },
    ],
    appName: 'Schood IELTS Writing Preparation',
    applicationCategory: 'EducationalApplication',
  },
  {
    key: 'toefl',
    family: 'toefl',
    category: 'service',
    path: '/toefl',
    navLabel: 'TOEFL',
    cardLabel: 'Core service',
    cardTitle: 'TOEFL iBT preparation platform',
    cardDescription: 'Timed TOEFL iBT practice, an estimated score after every test, and a study plan.',
    seoTitle: 'TOEFL Preparation Platform | TOEFL iBT Practice and Pacing | Schood',
    seoDescription:
      'Prepare for TOEFL iBT with realistic online practice, clearer pacing, and a focused training environment on Schood.',
    keywords: [
      'TOEFL preparation platform',
      'TOEFL iBT practice online',
      'TOEFL simulator',
      'TOEFL practice test',
      'TOEFL study platform',
    ],
    eyebrow: 'TOEFL iBT preparation',
    heroTitle: 'Prepare for TOEFL iBT at the pace of the real exam.',
    heroDescription:
      'Practise Reading, Listening and Writing online with realistic timing, see an estimated score after every test, and use the Playbook to decide what to study next.',
    heroBullets: [
      'A direct path into the TOEFL simulator.',
      'The TOEFL Playbook for strategy, a diagnostic and a personal study plan.',
      'TOEFL Complete: the simulator and Playbook Premium in one plan.',
    ],
    primaryCta: {
      label: 'Open TOEFL simulator',
      href: 'https://toefl.schood.online',
      description: 'Launch the TOEFL iBT simulator.',
      external: true,
    },
    secondaryCta: {
      label: 'Read the TOEFL Playbook',
      href: 'https://playbook.toefl.schood.online',
      description: 'Use the TOEFL Playbook for strategy modules, a diagnostic and a study plan.',
      external: true,
    },
    highlights: [
      { value: 'Online', label: 'practice access', detail: 'Everything runs in your browser. There is nothing to install.' },
      { value: 'Focused', label: 'training flow', detail: 'Every task is there to prepare you for the exam.' },
      { value: 'Platform', label: 'shared access', detail: 'One Schood account opens TOEFL and every other service you use.' },
    ],
    features: [
      {
        title: 'Practice with a clock',
        description: 'Work through a section or a whole test with realistic timing, so the pace is familiar before exam day.',
      },
      {
        title: 'An estimated score',
        description: 'After every test you get an estimated score report, so you can see where you stand.',
      },
      {
        title: 'A plan for what comes next',
        description: 'The TOEFL Playbook has strategy guides, a diagnostic and a personal study plan built around your results.',
      },
    ],
    outcomes: [
      'Get used to the timing before the real exam.',
      'See which section costs you the most points.',
      'Turn a test result into a study plan.',
    ],
    faq: [
      {
        question: 'What do I get for TOEFL on Schood?',
        answer: 'Timed practice tests with an estimated score, practice by section, and the TOEFL Playbook with strategy guides, a diagnostic and a study plan.',
      },
      {
        question: 'Where do I practise?',
        answer: 'In the TOEFL simulator at toefl.schood.online. You sign in there with your Schood account.',
      },
      {
        question: 'Is the score official?',
        answer: 'No. It is an estimate that helps you prepare. Only the exam itself gives an official TOEFL score.',
      },
    ],
    relatedLinks: [
      {
        label: 'TOEFL practice test page',
        href: '/toefl-practice-test',
        description: 'What the TOEFL practice tests are like.',
      },
      {
        label: 'TOEFL Playbook',
        href: 'https://playbook.toefl.schood.online',
        description: 'Strategy modules, a diagnostic and a personal study plan for TOEFL iBT.',
        external: true,
      },
      {
        label: 'TOEFL Complete',
        href: '/pricing?product=toefl-complete',
        description: 'The TOEFL simulator and Playbook Premium in one plan.',
      },
      {
        label: 'Open TOEFL simulator',
        href: 'https://toefl.schood.online',
        description: 'Go directly to the TOEFL simulator.',
        external: true,
      },
    ],
    appName: 'Schood TOEFL iBT Simulator',
    applicationCategory: 'EducationalApplication',
  },
  {
    key: 'toeflPracticeTest',
    family: 'toefl',
    category: 'intent',
    path: '/toefl-practice-test',
    navLabel: 'TOEFL practice',
    cardLabel: 'Mock tests',
    cardTitle: 'TOEFL practice test online',
    cardDescription: 'TOEFL iBT practice tests online, with realistic timing and an estimated score.',
    seoTitle: 'TOEFL Practice Test Online | TOEFL iBT Preparation | Schood',
    seoDescription:
      'Practice for TOEFL iBT online with a focused simulator path built for realistic preparation on Schood.',
    keywords: [
      'TOEFL practice test online',
      'TOEFL iBT practice test',
      'TOEFL mock test',
      'TOEFL practice exam',
      'TOEFL online preparation',
    ],
    eyebrow: 'TOEFL practice tests',
    heroTitle: 'Take a TOEFL practice test and see what to work on next.',
    heroDescription:
      'Practise online with realistic timing, get an estimated score report after every test, and go back to the sections that need work.',
    heroBullets: [
      'Realistic timing, so you learn the pace of the exam.',
      'An estimated score report after every test.',
      'Practice by section when a whole test is too much for one day.',
    ],
    primaryCta: {
      label: 'Start TOEFL practice',
      href: 'https://toefl.schood.online',
      description: 'Launch the TOEFL simulator.',
      external: true,
    },
    secondaryCta: {
      label: 'Open TOEFL overview',
      href: '/toefl',
      description: 'Everything Schood has for TOEFL.',
    },
    highlights: [
      { value: 'Timed', label: 'practice', detail: 'Work against the clock, as you will in the exam.' },
      { value: 'Estimated', label: 'score report', detail: 'See where you stand after every test.' },
      { value: 'By section', label: 'when you need it', detail: 'Work only on the section that needs it.' },
    ],
    features: [
      {
        title: 'Find the weak section',
        description: 'A practice test shows whether Reading, Listening or Writing needs your time most.',
      },
      {
        title: 'Get used to the clock',
        description: 'Realistic timing makes the pace of the exam feel familiar.',
      },
      {
        title: 'Know what to do after it',
        description: 'Take your result to the TOEFL Playbook, where a diagnostic turns it into a study plan.',
      },
    ],
    outcomes: [
      'Check your level before you book the exam.',
      'Rehearse the timing of every section.',
      'Measure your progress with a new test every few weeks.',
    ],
    faq: [
      {
        question: 'What happens after a practice test?',
        answer: 'You get an estimated score report. Then practise the weakest section on its own, or take the result to the TOEFL Playbook for a study plan.',
      },
      {
        question: 'Should I take a whole test or one section?',
        answer: 'Take a whole test to check your level and your pace. Work on one section when you already know what is weak.',
      },
      {
        question: 'Do I need a separate account?',
        answer: 'No. Your Schood account opens the simulator, the Playbook and your plans.',
      },
    ],
    relatedLinks: [
      {
        label: 'TOEFL overview',
        href: '/toefl',
        description: 'Everything Schood has for TOEFL.',
      },
      {
        label: 'TOEFL Playbook',
        href: 'https://playbook.toefl.schood.online',
        description: 'Plan your preparation with strategy modules and a diagnostic.',
        external: true,
      },
      {
        label: 'TOEFL prices',
        href: '/pricing?product=toefl-complete',
        description: 'See TOEFL Complete and every TOEFL plan.',
      },
      {
        label: 'TOEFL simulator',
        href: 'https://toefl.schood.online',
        description: 'Go directly into TOEFL practice.',
        external: true,
      },
    ],
    appName: 'Schood TOEFL Practice Test',
    applicationCategory: 'EducationalApplication',
  },
  {
    key: 'sat',
    family: 'sat',
    category: 'service',
    path: '/sat',
    navLabel: 'SAT',
    cardLabel: 'Core service',
    cardTitle: 'Digital SAT preparation platform',
    cardDescription: 'Adaptive-style Digital SAT tests, daily drills and a study plan.',
    seoTitle: 'Digital SAT Preparation Platform | Online SAT Practice | Schood',
    seoDescription:
      'Prepare for the Digital SAT online with adaptive-style practice tests, daily drills and a personal study plan on Schood.',
    keywords: [
      'Digital SAT preparation',
      'SAT practice online',
      'SAT simulator',
      'Digital SAT practice platform',
      'online SAT prep',
    ],
    eyebrow: 'Digital SAT preparation',
    heroTitle: 'Take the test, find the gap, and practise exactly that.',
    heroDescription:
      'Full Digital SAT practice tests show where you lose points. Practice Lab gives you daily drills on those topics, and the Playbook gives you the strategy and a study plan.',
    heroBullets: [
      'Direct access into the SAT simulator for full adaptive-style tests.',
      'SAT Practice Lab for daily drills and the SAT Playbook for strategy and a study plan.',
      'SAT Complete: the simulator, Practice Lab and Playbook Premium in one plan.',
    ],
    primaryCta: {
      label: 'Open SAT simulator',
      href: 'https://sat.schood.online',
      description: 'Launch the Digital SAT simulator.',
      external: true,
    },
    secondaryCta: {
      label: 'Open SAT Practice Lab',
      href: 'https://practice.sat.schood.online',
      description: 'Daily adaptive drills, a mistake notebook and spaced review between mock tests.',
      external: true,
    },
    highlights: [
      { value: 'Digital', label: 'exam focus', detail: 'Reading and Writing and Math modules, as in the Digital SAT.' },
      { value: 'Scored', label: 'after every test', detail: 'The report breaks your result down by topic.' },
      { value: 'Modules', label: 'or full tests', detail: 'Open the simulator and begin with one module or a full test.' },
    ],
    features: [
      {
        title: 'Tests that feel like test day',
        description: 'Adaptive-style modules with realistic timing prepare you for the format as well as the questions.',
      },
      {
        title: 'Your mistakes come back',
        description: 'Practice Lab keeps a mistake notebook and brings questions back for review.',
      },
      {
        title: 'A plan you can follow',
        description: 'The SAT Playbook reads your results and builds a personal study plan.',
      },
    ],
    outcomes: [
      'Learn how the Digital SAT works before you sit it.',
      'Find out which topics cost you points.',
      'Practise a little every day between full tests.',
    ],
    faq: [
      {
        question: 'What do I get for the SAT on Schood?',
        answer: 'The SAT simulator for full tests, SAT Practice Lab for daily drills, and the SAT Playbook for strategy and a study plan. SAT Complete includes all three.',
      },
      {
        question: 'Where do I take the tests?',
        answer: 'In the SAT simulator at sat.schood.online. You sign in there with your Schood account.',
      },
      {
        question: 'Where should I start?',
        answer: 'Take one full test first. Its report shows which topics to work on in Practice Lab.',
      },
    ],
    relatedLinks: [
      {
        label: 'Digital SAT practice test page',
        href: '/digital-sat-practice-test',
        description: 'What the Digital SAT practice tests are like.',
      },
      {
        label: 'SAT Playbook',
        href: 'https://playbook.sat.schood.online',
        description: 'Strategy modules, a diagnostic and a personal SAT study plan.',
        external: true,
      },
      {
        label: 'SAT Complete',
        href: '/pricing?product=sat-complete',
        description: 'The simulator, Practice Lab and Playbook Premium in one plan.',
      },
      {
        label: 'SAT simulator',
        href: 'https://sat.schood.online',
        description: 'Launch the SAT simulator directly.',
        external: true,
      },
    ],
    appName: 'Schood Digital SAT Simulator',
    applicationCategory: 'EducationalApplication',
  },
  {
    key: 'digitalSatPracticeTest',
    family: 'sat',
    category: 'intent',
    path: '/digital-sat-practice-test',
    navLabel: 'SAT practice',
    cardLabel: 'Mock tests',
    cardTitle: 'Digital SAT practice test',
    cardDescription: 'Full Digital SAT practice tests with realistic timing and a scored report.',
    seoTitle: 'Digital SAT Practice Test | Online SAT Practice | Schood',
    seoDescription:
      'Take full Digital SAT practice tests online on Schood, with adaptive-style modules, realistic timing and a scored report.',
    keywords: [
      'Digital SAT practice test',
      'SAT practice test online',
      'Digital SAT mock test',
      'SAT exam simulation',
      'online SAT practice',
    ],
    eyebrow: 'Digital SAT practice tests',
    heroTitle: 'See your Digital SAT level before test day.',
    heroDescription:
      'Take a full test with adaptive-style Reading and Writing and Math modules. Afterwards, a scored report shows which topics to practise.',
    heroBullets: [
      'Adaptive-style modules with realistic timing.',
      'A scored report broken down by topic.',
      'Single modules when you have less time.',
    ],
    primaryCta: {
      label: 'Start SAT practice',
      href: 'https://sat.schood.online',
      description: 'Launch the SAT simulator for Digital SAT practice.',
      external: true,
    },
    secondaryCta: {
      label: 'View SAT overview',
      href: '/sat',
      description: 'Everything Schood has for the SAT.',
    },
    highlights: [
      { value: 'Full-length', label: 'tests', detail: 'Reading and Writing and Math, one after the other.' },
      { value: 'Clear', label: 'scored report', detail: 'See your result topic by topic after every test.' },
      { value: 'Single', label: 'modules', detail: 'Practise one module when a full test is too long.' },
    ],
    features: [
      {
        title: 'Know where the points go',
        description: 'The report breaks your score down by topic, so you know what to study first.',
      },
      {
        title: 'Practise at the right pace',
        description: 'Every module is timed, so you learn how long you can spend on a question.',
      },
      {
        title: 'Then fix the weak topics',
        description: 'SAT Practice Lab turns what you missed into daily drills and spaced review.',
      },
    ],
    outcomes: [
      'Check your level before you register for the exam.',
      'Get used to the timing of every module.',
      'See whether your practice between tests is working.',
    ],
    faq: [
      {
        question: 'How often should I take a full test?',
        answer: 'Leave enough time between tests to work on what the last one showed. A full test measures your progress, and the practice in between creates it.',
      },
      {
        question: 'Is the score official?',
        answer: 'No. It shows how you did on this practice test. Only the exam itself gives an official SAT score.',
      },
      {
        question: 'Which plan includes the tests?',
        answer: 'The SAT simulator has its own plan, and SAT Complete includes the simulator, Practice Lab and Playbook Premium together.',
      },
    ],
    relatedLinks: [
      {
        label: 'SAT overview',
        href: '/sat',
        description: 'Everything Schood has for the SAT.',
      },
      {
        label: 'SAT Practice Lab',
        href: 'https://practice.sat.schood.online',
        description: 'Drill the domains your practice test showed as weak.',
        external: true,
      },
      {
        label: 'SAT prices',
        href: '/pricing?product=sat-complete',
        description: 'See SAT Complete and every SAT plan.',
      },
      {
        label: 'SAT simulator',
        href: 'https://sat.schood.online',
        description: 'Go directly into Digital SAT practice.',
        external: true,
      },
    ],
    appName: 'Schood Digital SAT Practice Test',
    applicationCategory: 'EducationalApplication',
  },
  {
    key: 'english',
    family: 'english',
    category: 'service',
    path: '/english',
    navLabel: 'English',
    cardLabel: 'Core service',
    cardTitle: 'English skills platform',
    cardDescription: 'Reading, writing, listening, speaking, grammar, vocabulary and immersion, connected in one place.',
    seoTitle: 'English Skills Platform | Reading, Writing, Listening, Speaking, Grammar | Schood',
    seoDescription:
      'Practise English reading, writing, listening, speaking, grammar and vocabulary on Schood, with one shared progress profile across every skill.',
    keywords: [
      'English skills platform',
      'English reading practice',
      'English writing practice',
      'English listening practice',
      'English grammar practice',
      'English learning platform',
    ],
    eyebrow: 'English skills ecosystem',
    heroTitle: 'Build every English skill without losing sight of what comes next.',
    heroDescription:
      'Practice reading, listening, writing, speaking, grammar, vocabulary, and real-world use as one connected learning path. Schood uses your work in each skill to guide the next one.',
    heroBullets: [
      'Choose the skill that matters today without losing your shared progress.',
      'Turn mistakes into focused review and a clear next activity.',
      'Move saved vocabulary and corrected patterns into real English use.',
    ],
    primaryCta: {
      label: 'Open English hub',
      href: 'https://english.schood.online',
      description: 'Open the English hub.',
      external: true,
    },
    secondaryCta: {
      label: 'Explore plans',
      href: '/plans',
      description: 'See platform plans and shared access.',
    },
    highlights: [
      { value: '7', label: 'connected skills', detail: 'Reading, Writing, Listening, Speaking, Grammar, Vocabulary, and Immersion.' },
      { value: '1', label: 'shared plan', detail: 'Your activity, review, and progress come together in the English hub.' },
      { value: 'Cross-skill', label: 'practice', detail: 'What you learn in one skill becomes useful work in another.' },
    ],
    features: [
      {
        title: 'Know what to practice today',
        description: 'Your hub brings together current weaknesses, due review, and the next useful activity instead of leaving you to choose blindly.',
      },
      {
        title: 'Turn mistakes into a recovery route',
        description: 'A listening miss can become vocabulary review, a repeated writing error can become grammar repair, and both can return to real use.',
      },
      {
        title: 'Remember progress across skills',
        description: 'One English profile keeps your completed work, saved vocabulary, review pressure, and recommendations connected.',
      },
    ],
    outcomes: [
      'Start with the skill that matches your goal today.',
      'Receive focused correction and a useful retry instead of a score alone.',
      'Carry stronger language into speaking, writing, and real-world missions.',
    ],
    faq: [
      {
        question: 'What is included in Schood English?',
        answer: 'The English ecosystem spans reading, writing, listening, speaking, grammar, vocabulary, and immersion, with the English hub acting as the main connector.',
      },
      {
        question: 'Why put English on the main platform too?',
        answer: 'It helps you see how the seven skills work together, choose a starting point, and understand how completed work shapes review and recommendations.',
      },
      {
        question: 'Does this replace the English hub?',
        answer: 'No. This page helps you choose a starting point; the English hub holds your daily plan, weaknesses, review, and weekly progress after sign-in.',
      },
    ],
    relatedLinks: [
      {
        label: 'English hub',
        href: 'https://english.schood.online',
        description: 'Open the main English hub.',
        external: true,
      },
      {
        label: 'English reading service',
        href: 'https://english.schood.online/reading',
        description: 'Go directly to English Reading.',
        external: true,
      },
      {
        label: 'English writing service',
        href: 'https://english.schood.online/writing',
        description: 'Go directly to English Writing.',
        external: true,
      },
    ],
    appName: 'Schood English Hub',
    applicationCategory: 'EducationalApplication',
  },
  {
    key: 'noeos',
    family: 'learning',
    category: 'service',
    path: '/noeos',
    navLabel: 'Noeos',
    cardLabel: 'For learners',
    cardTitle: 'Noeos: learn anything',
    cardDescription: 'Bring a book or a question, close the book, and see what you really know.',
    seoTitle: 'Noeos by Schood | A Place to Learn Anything',
    seoDescription: 'Noeos by Schood is a place to learn anything: a space for each subject, ideas that remember what you have shown, and problems that say which mistake you made.',
    keywords: ['Noeos', 'learn anything', 'study app', 'active recall', 'practice problems with solutions', 'exam study plan'],
    eyebrow: 'For learners',
    heroTitle: 'A quiet place to learn anything, and to see what you really know.',
    heroDescription: 'Make a space for each subject and bring your own books, notes or a topic. Noeos remembers every idea by what you have shown you can do with it: recall it, use it, explain it.',
    heroBullets: [
      'Close the book, write what you remember, and see what came back.',
      'The app works out every solution itself, so a wrong answer can tell you which mistake you made.',
      'Fifty templates for anything you want to learn, whatever the subject.',
    ],
    primaryCta: { label: 'Open Noeos', href: 'https://noeos.schood.online', description: 'Try the example without an account. Your Schood account keeps your spaces together on all your devices.', external: true },
    secondaryCta: { label: 'See prices', href: '/pricing?product=noeos', description: 'Plus, Pro and Together have all the templates and tools. They differ in room, AI and places for five people.' },
    highlights: [
      { value: '50', label: 'templates', detail: 'For a language, an exam, a book, a skill or a question of your own. Each one is set up to begin at once.' },
      { value: '4', label: 'things an idea remembers', detail: 'You met it, recalled it, used it, explained it. Reading alone counts for nothing.' },
      { value: 'No AI', label: 'needed', detail: 'Answers and solutions are computed, and what to repeat today comes from your own answers. AI joins in only when you ask it to.' },
    ],
    features: [
      { title: 'Close the book', description: 'Read a page, close it and write what is left in your head. Noeos puts your words beside the page and shows what is missing.' },
      { title: 'Mistakes with a name', description: 'Many wrong answers come from a known mistake, such as a lost minus. Noeos says which one it was, and knows it again next time.' },
      { title: 'A frame to start from', description: 'For an exam by a date, a language, a book, a skill or a project. It sets up the pages, and you change anything in them.' },
      { title: 'Eleven subjects ready to open', description: 'Algebra, calculus, chance, motion, chemistry, German, Korean, Turkish, two of English and JavaScript, with explanations and problems that never run out.' },
      { title: 'Somebody to talk it through with', description: 'An AI tutor who only asks, an examiner, a pupil you teach, or a partner in the language you are learning. What it writes is always marked.' },
    ],
    outcomes: [
      'Know what to repeat today, with a reason for each line.',
      'See the difference between a page you have read and an idea you can use.',
      'Learn a subject from your own books, in your own order.',
    ],
    faq: [
      { question: 'What does Noeos cost?', answer: 'You choose a plan, and every plan has all the templates, tools and ready subjects. For 30 days, Plus is 39,000 UZS with any number of spaces and 200 MB, Pro is 79,000 UZS with 500 MB and the most AI, and Together is 149,000 UZS: Plus for five people. A year costs as much as ten months.' },
      { question: 'Does it use AI?', answer: 'Only when you ask it to. Problems, checking and your plan are worked out by rules. AI can explain another way, listen to your explanation, draft a course, read a photographed page or talk with you. It can be wrong, and you can switch it off.' },
      { question: 'What happens when Plus ends?', answer: 'Nothing is taken away. You can open, read and download everything you made. To work on it again, choose a plan.' },
      { question: 'Which languages does Noeos speak?', answer: 'English, Russian and Uzbek, with the ready subjects in all three. The books and notes you bring can be in any language.' },
    ],
    relatedLinks: [
      { label: 'Try it on one page', href: 'https://noeos.schood.online/#try', description: 'Read five sentences, close the book, and see what came back.', external: true },
      { label: 'Noeos plans', href: '/pricing?product=noeos', description: 'Compare Plus, Pro and Together.' },
      { label: 'Schood English', href: '/english', description: 'Seven English skills on one learning path.' },
    ],
    appName: 'Noeos',
    applicationCategory: 'EducationalApplication',
  },
  {
    key: 'kleon',
    family: 'companies',
    category: 'service',
    path: '/kleon',
    navLabel: 'Kleon',
    cardLabel: 'For companies',
    cardTitle: 'Kleon: hiring and onboarding',
    cardDescription: 'Teach applicants your job, test what they learned, interview, send the offer and run the first days.',
    seoTitle: 'Kleon by Schood | Hiring and Onboarding Software for Companies',
    seoDescription: 'Kleon by Schood teaches applicants your job, tests what they learned, books interviews, sends offers and runs the first days. In English, Russian and Uzbek.',
    keywords: ['Kleon', 'hiring software', 'employee onboarding software', 'pre-employment testing', 'staff training platform', 'recruitment software Uzbekistan'],
    eyebrow: 'For companies',
    heroTitle: 'Hire people by how they work, not by how they write a CV.',
    heroDescription: 'One link takes an applicant through your lessons, a test, the interview, your decision, the offer and the first days. For a warehouse, a bank branch, a shop or any other job.',
    heroBullets: [
      'Ready packs with lessons, tests and interview questions, or your own.',
      'People decide, with written reasons. There are no automatic refusals.',
      'Applicants need no account and never pay.',
    ],
    primaryCta: { label: 'Open Kleon', href: 'https://kleon.schood.online', description: 'See how it works, or sign in with your Schood account and set up your company.', external: true },
    secondaryCta: { label: 'See prices', href: '/pricing?product=kleon', description: 'Plans differ only by how many vacancies are open at once. Setting everything up needs no plan.' },
    highlights: [
      { value: '6', label: 'steps on one link', detail: 'Learn, take the test, meet, get an answer, accept the offer, start work.' },
      { value: '3', label: 'languages', detail: 'English, Russian and Uzbek, for your team and for applicants.' },
      { value: '8', label: 'ready packs', detail: 'Shop, café, hotel, courier, call centre, warehouse, bank and factory. Change anything in them.' },
    ],
    features: [
      { title: 'Lessons and tests from your own work', description: 'Applicants learn the job first and are tested on what they learned, so the test says something about the work.' },
      { title: 'Interviews and offers in order', description: 'Times that suit everyone, the same questions for each applicant, written marks, then the offer to accept or question.' },
      { title: 'The first days, planned', description: 'A day-by-day plan with lessons, checks and a person responsible for each item, plus courses that end in a certificate.' },
    ],
    outcomes: [
      'Stop explaining the same job to every applicant: the lesson does it.',
      'Compare people by the same test and the same questions.',
      'See who waits for an answer, and for how long.',
    ],
    faq: [
      { question: 'What does Kleon cost?', answer: 'Plans start at 490,000 UZS for 30 days with two open vacancies. A year costs the same as ten months. Setting up vacancies, lessons and tests needs no plan.' },
      { question: 'Do we need a separate account?', answer: 'No. Kleon uses the same Schood account as every other Schood service, and you pay on the same checkout.' },
      { question: 'Can we pay by contract?', answer: 'Write to Schood through the contact page. We agree the terms with you and open your workspace.' },
    ],
    relatedLinks: [
      { label: 'How Kleon works', href: 'https://kleon.schood.online/how', description: 'Every step, from the application to the first shift.', external: true },
      { label: 'Ready packs', href: 'https://kleon.schood.online/packs', description: 'What is inside the warehouse, bank and shop packs.', external: true },
      { label: 'Kleon plans', href: '/pricing?product=kleon', description: 'Compare the plans and buy one.' },
    ],
    appName: 'Kleon',
    applicationCategory: 'BusinessApplication',
  },
];

export const discoveryPages = pages;

export const discoveryPagesByKey = pages.reduce<Record<DiscoveryPageKey, DiscoveryPageConfig>>((acc, page) => {
  acc[page.key] = page;
  return acc;
}, {} as Record<DiscoveryPageKey, DiscoveryPageConfig>);

export const featuredDiscoveryPages = pages.filter((page) => page.category === 'service');

export const discoveryPageCards = pages.map((page) => ({
  key: page.key,
  category: page.category,
  label: page.cardLabel,
  title: page.cardTitle,
  description: page.cardDescription,
  path: page.path,
}));

export const getDiscoveryPageForProductSlug = (slug: string): string | null => {
  const normalized = slug.trim().toLowerCase();
  if (!normalized) return null;
  if (normalized.startsWith('ielts')) return '/ielts';
  if (normalized.startsWith('toefl')) return '/toefl';
  if (normalized.startsWith('sat')) return '/sat';
  if (normalized.startsWith('english-')) return '/english';
  if (normalized === 'noeos') return '/noeos';
  if (normalized === 'kleon') return '/kleon';
  return null;
};
