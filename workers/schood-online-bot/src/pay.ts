/** /pay: explains how to pay on schood.online. Nothing is sold in the bot: Telegram allows only Stars for that. */
const words = {
  en: {
    text: "<b>How to pay for Schood</b>\n\nChoose a plan on schood.online and pay there.\n\n<b>Card from Uzbekistan:</b> Click.\n<b>Card from another country:</b> Tribute, for most plans. It has Telegram's verified badge, and Schood never sees your card.\n\nConnect this Telegram to your Schood account first. Then we know a Tribute payment is yours, and your plan switches on by itself.",
    plans: "See the plans", connect: "Connect my Telegram",
  },
  ru: {
    text: "<b>Как оплатить Schood</b>\n\nВыберите тариф на schood.online и оплатите там.\n\n<b>Карта Узбекистана:</b> Click.\n<b>Карта другой страны:</b> Tribute, для большинства тарифов. У него есть официальная галочка Telegram, а Schood не видит данные вашей карты.\n\nСначала подключите этот Telegram к аккаунту Schood. Тогда мы узнаем ваш платёж в Tribute, и тариф включится сам.",
    plans: "Посмотреть тарифы", connect: "Подключить мой Telegram",
  },
  uz: {
    text: "<b>Schood uchun qanday to‘lanadi</b>\n\nTarifni schood.online saytida tanlang va o‘sha yerda to‘lang.\n\n<b>O‘zbekiston kartasi:</b> Click.\n<b>Boshqa davlat kartasi:</b> Tribute, ko‘p tariflar uchun. Uni Telegram tasdiqlagan, Schood esa kartangiz ma’lumotini ko‘rmaydi.\n\nAvval shu Telegramni Schood hisobingizga ulang. Shunda Tributedagi to‘lov sizniki ekanini bilamiz va tarif o‘zi yoqiladi.",
    plans: "Tariflarni ko‘rish", connect: "Telegramimni ulash",
  },
} as const;

export const payMessage = (siteUrl: string, languageCode?: string): { text: string; rows: { text: string; url: string }[][] } => {
  const code = String(languageCode ?? "").slice(0, 2).toLowerCase();
  const w = code === "ru" || code === "uz" ? words[code] : words.en;
  return { text: w.text, rows: [[{ text: w.plans, url: `${siteUrl}/pricing` }], [{ text: w.connect, url: `${siteUrl}/account?telegram=link` }]] };
};
