/** /pay: explains how to pay on schood.online. Nothing is sold in the bot: Telegram allows only Stars for that. */
/** Tribute is reviewing our products and nobody can buy there, so nobody is sent there. Set to true when it opens again. */
const TRIBUTE_OPEN = false;
const clickOnly = {
  en: "<b>How to pay for Schood</b>\n\nChoose a plan on schood.online and pay there with Click.",
  ru: "<b>Как оплатить Schood</b>\n\nВыберите тариф на schood.online и оплатите там через Click.",
  uz: "<b>Schood uchun qanday to‘lanadi</b>\n\nTarifni schood.online saytida tanlang va o‘sha yerda Click orqali to‘lang.",
} as const;

const words = {
  en: {
    text: "<b>How to pay for Schood</b>\n\nChoose a plan on schood.online and pay there.\n\n<b>Card from Uzbekistan:</b> Click.\n<b>Card from another country:</b> Tribute, for most plans. It has Telegram's verified badge, and Schood never sees your card.",
    connected: "This Telegram is already connected to your Schood account. After you pay, your plan switches on by itself.",
    notConnected: "If you haven't connected this Telegram to your Schood account yet, do that first. Then we know a Tribute payment is yours, and your plan switches on by itself.",
    plans: "See the plans", connect: "Connect my Telegram",
  },
  ru: {
    text: "<b>Как оплатить Schood</b>\n\nВыберите тариф на schood.online и оплатите там.\n\n<b>Карта Узбекистана:</b> Click.\n<b>Карта другой страны:</b> Tribute, для большинства тарифов. У него есть официальная галочка Telegram, а Schood не видит данные вашей карты.",
    connected: "Этот Telegram уже подключён к вашему аккаунту Schood. После оплаты тариф включится сам.",
    notConnected: "Если этот Telegram ещё не подключён к аккаунту Schood, сначала подключите его. Тогда мы узнаем ваш платёж в Tribute, и тариф включится сам.",
    plans: "Посмотреть тарифы", connect: "Подключить мой Telegram",
  },
  uz: {
    text: "<b>Schood uchun qanday to‘lanadi</b>\n\nTarifni schood.online saytida tanlang va o‘sha yerda to‘lang.\n\n<b>O‘zbekiston kartasi:</b> Click.\n<b>Boshqa davlat kartasi:</b> Tribute, ko‘p tariflar uchun. Uni Telegram tasdiqlagan, Schood esa kartangiz ma’lumotini ko‘rmaydi.",
    connected: "Bu Telegram Schood hisobingizga ulangan. To‘laganingizdan keyin tarif o‘zi yoqiladi.",
    notConnected: "Bu Telegram Schood hisobingizga hali ulanmagan bo‘lsa, avval uni ulang. Shunda Tributedagi to‘lov sizniki ekanini bilamiz va tarif o‘zi yoqiladi.",
    plans: "Tariflarni ko‘rish", connect: "Telegramimni ulash",
  },
} as const;

export const payMessage = (siteUrl: string, languageCode: string | undefined, connected: boolean): { text: string; rows: { text: string; url: string }[][] } => {
  const code = String(languageCode ?? "").slice(0, 2).toLowerCase();
  const lang = code === "ru" || code === "uz" ? code : "en";
  const w = words[lang];
  const rows = [[{ text: w.plans, url: `${siteUrl}/pricing` }]];
  if (!TRIBUTE_OPEN) return { text: clickOnly[lang], rows };
  if (!connected) rows.push([{ text: w.connect, url: `${siteUrl}/account?telegram=link` }]);
  return { text: `${w.text}\n\n${connected ? w.connected : w.notConnected}`, rows };
};
