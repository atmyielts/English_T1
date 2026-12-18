// Result-card strings in the three learner languages. Product names (Schood,
// IELTS, SAT) stay unchanged in every language (brand typography rule).
// Claims stay modest: a practice result is never called an official score.

export type ShareLocale = 'en' | 'uz' | 'ru';

type Copy = {
  placementLabel: string;
  placementHeadline: string;
  placementDetail: string;
  placementDetailIelts: string;
  placementMessage: string;
  ieltsLabel: string;
  ieltsHeadline: string;
  ieltsDetail: string;
  ieltsMessage: string;
  satLabel: string;
  satHeadline: string;
  satDetail: string;
  satMessage: string;
  arrivalPlacementTitle: string;
  arrivalPlacementBody: string;
  arrivalPlacementCta: string;
  arrivalIeltsTitle: string;
  arrivalSatTitle: string;
  arrivalPracticeBody: string;
  arrivalPracticeCta: string;
  dialog: {
    button: string;
    title: string;
    format: string;
    story: string;
    square: string;
    preview: string;
    share: string;
    download: string;
    telegram: string;
    copy: string;
    copied: string;
    copyFailed: string;
    making: string;
    failed: string;
    shared: string;
    downloaded: string;
    close: string;
    privacy: string;
    ieltsGuide: string;
  };
};

export const COPY: Record<ShareLocale, Copy> = {
  en: {
    placementLabel: 'Placement test',
    placementHeadline: 'My English level',
    placementDetail: 'Free placement test on Schood English.',
    placementDetailIelts: 'IELTS about {range}. Free placement test on Schood English.',
    placementMessage: 'My English level is {level} on the free Schood placement test. Find yours:',
    ieltsLabel: 'IELTS practice',
    ieltsHeadline: 'My IELTS practice band',
    ieltsDetail: 'A practice set on Schood, not an official IELTS score.',
    ieltsMessage: 'I got band {band} in an IELTS practice set on Schood. Try one:',
    satLabel: 'SAT practice',
    satHeadline: 'Questions right in SAT practice',
    satDetail: 'A practice set on Schood, not an official SAT score.',
    satMessage: 'I got {correct} of {total} right in a SAT practice set on Schood. Try one:',
    arrivalPlacementTitle: 'A friend reached {level} on the Schood placement test',
    arrivalPlacementBody: 'Find your own English level. Create a free Schood account and take the placement test.',
    arrivalPlacementCta: 'Find my level',
    arrivalIeltsTitle: 'A friend got band {band} in IELTS practice on Schood',
    arrivalSatTitle: 'A friend got {correct} of {total} right in SAT practice on Schood',
    arrivalPracticeBody: 'Practise the same kind of questions. Create a free Schood account to start.',
    arrivalPracticeCta: 'Create an account',
    dialog: {
      button: 'Share result',
      title: 'Share your result',
      format: 'Card size',
      story: 'Story',
      square: 'Square',
      preview: 'Card preview',
      share: 'Share image',
      download: 'Download',
      telegram: 'Send in Telegram',
      copy: 'Copy link',
      copied: 'Link copied.',
      copyFailed: 'Could not copy. Select the link and copy it.',
      making: 'Making your card…',
      failed: "Couldn't make the image. Please try again.",
      shared: 'Shared!',
      downloaded: 'Saved to your downloads.',
      close: 'Close',
      privacy: 'The card and link show only this result, never your name.',
      ieltsGuide: 'The IELTS range is a rough guide from the published CEFR alignment, not an IELTS score.',
    },
  },
  uz: {
    placementLabel: 'Daraja testi',
    placementHeadline: 'Mening ingliz tili darajam',
    placementDetail: 'Schood English’dagi bepul daraja testi.',
    placementDetailIelts: 'IELTS taxminan {range}. Schood English’dagi bepul daraja testi.',
    placementMessage: 'Schood’ning bepul daraja testida ingliz tili darajam {level}. O‘zingiznikini bilib oling:',
    ieltsLabel: 'IELTS mashqi',
    ieltsHeadline: 'IELTS mashqidagi balim',
    ieltsDetail: 'Schood’dagi mashq to‘plami, rasmiy IELTS bali emas.',
    ieltsMessage: 'Schood’dagi IELTS mashq to‘plamida {band} ball oldim. Siz ham sinab ko‘ring:',
    satLabel: 'SAT mashqi',
    satHeadline: 'SAT mashqidagi to‘g‘ri javoblar',
    satDetail: 'Schood’dagi mashq to‘plami, rasmiy SAT bali emas.',
    satMessage: 'Schood’dagi SAT mashq to‘plamida {total} tadan {correct} tasini to‘g‘ri yechdim. Siz ham sinab ko‘ring:',
    arrivalPlacementTitle: 'Do‘stingiz Schood daraja testida {level} darajani oldi',
    arrivalPlacementBody: 'O‘z ingliz tili darajangizni bilib oling. Bepul Schood hisobini oching va daraja testini topshiring.',
    arrivalPlacementCta: 'Darajamni bilish',
    arrivalIeltsTitle: 'Do‘stingiz Schood’dagi IELTS mashqida {band} ball oldi',
    arrivalSatTitle: 'Do‘stingiz Schood’dagi SAT mashqida {total} tadan {correct} tasini to‘g‘ri yechdi',
    arrivalPracticeBody: 'Xuddi shunday savollarni mashq qiling. Boshlash uchun bepul Schood hisobini oching.',
    arrivalPracticeCta: 'Hisob ochish',
    dialog: {
      button: 'Natijani ulashish',
      title: 'Natijangizni ulashing',
      format: 'Karta o‘lchami',
      story: 'Story',
      square: 'Kvadrat',
      preview: 'Karta ko‘rinishi',
      share: 'Rasmni ulashish',
      download: 'Yuklab olish',
      telegram: 'Telegramda yuborish',
      copy: 'Havolani nusxalash',
      copied: 'Havola nusxalandi.',
      copyFailed: 'Nusxalab bo‘lmadi. Havolani belgilab, nusxalang.',
      making: 'Karta tayyorlanmoqda…',
      failed: 'Rasmni yaratib bo‘lmadi. Qayta urinib ko‘ring.',
      shared: 'Ulashildi!',
      downloaded: 'Yuklab olinganlarga saqlandi.',
      close: 'Yopish',
      privacy: 'Karta va havolada faqat shu natija ko‘rinadi, ismingiz emas.',
      ieltsGuide: 'IELTS oralig‘i CEFR bo‘yicha e’lon qilingan moslikdan olingan taxmin, IELTS bali emas.',
    },
  },
  ru: {
    placementLabel: 'Тест уровня',
    placementHeadline: 'Мой уровень английского',
    placementDetail: 'Бесплатный тест уровня в Schood English.',
    placementDetailIelts: 'IELTS примерно {range}. Бесплатный тест уровня в Schood English.',
    placementMessage: 'Мой уровень английского по бесплатному тесту Schood — {level}. Узнайте свой:',
    ieltsLabel: 'Практика IELTS',
    ieltsHeadline: 'Мой балл в практике IELTS',
    ieltsDetail: 'Практический набор в Schood, не официальный балл IELTS.',
    ieltsMessage: 'Я получил(а) {band} в практическом наборе IELTS в Schood. Попробуйте сами:',
    satLabel: 'Практика SAT',
    satHeadline: 'Верных ответов в практике SAT',
    satDetail: 'Практический набор в Schood, не официальный балл SAT.',
    satMessage: 'Я решил(а) верно {correct} из {total} в практическом наборе SAT в Schood. Попробуйте сами:',
    arrivalPlacementTitle: 'Ваш друг получил уровень {level} в тесте Schood',
    arrivalPlacementBody: 'Узнайте свой уровень английского. Создайте бесплатный аккаунт Schood и пройдите тест уровня.',
    arrivalPlacementCta: 'Узнать мой уровень',
    arrivalIeltsTitle: 'Ваш друг получил {band} в практике IELTS в Schood',
    arrivalSatTitle: 'Ваш друг решил верно {correct} из {total} в практике SAT в Schood',
    arrivalPracticeBody: 'Потренируйтесь на таких же заданиях. Создайте бесплатный аккаунт Schood, чтобы начать.',
    arrivalPracticeCta: 'Создать аккаунт',
    dialog: {
      button: 'Поделиться результатом',
      title: 'Поделитесь результатом',
      format: 'Размер карточки',
      story: 'Сторис',
      square: 'Квадрат',
      preview: 'Предпросмотр карточки',
      share: 'Поделиться картинкой',
      download: 'Скачать',
      telegram: 'Отправить в Telegram',
      copy: 'Скопировать ссылку',
      copied: 'Ссылка скопирована.',
      copyFailed: 'Не удалось скопировать. Выделите ссылку и скопируйте её.',
      making: 'Готовим карточку…',
      failed: 'Не удалось создать картинку. Попробуйте ещё раз.',
      shared: 'Готово!',
      downloaded: 'Сохранено в загрузки.',
      close: 'Закрыть',
      privacy: 'На карточке и в ссылке только этот результат, без вашего имени.',
      ieltsGuide: 'Диапазон IELTS — ориентир по опубликованному соответствию CEFR, а не балл IELTS.',
    },
  },
};
