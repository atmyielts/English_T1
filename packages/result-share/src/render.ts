// Draws a result card in the browser (canvas → PNG). Nothing is rendered or
// stored on a server. The layout follows the Schood brand kit's Story master
// (brand-materials/05-layout-masters/story-*.svg): navy canvas, the outlined
// white service signature, one big message, the logo-derived ribbon cropped at
// the edge, a lime rule and the destination underneath.

import soraUrl from '../../service-design/assets/Sora-Variable.ttf?url';
import manropeUrl from '../../service-design/assets/Manrope-Variable.ttf?url';
import { CARD_SIZES, wrapLines, type ResultCardText, type ShareCardFormat } from './content.ts';

// Brand tokens (brand-materials/02-colour/brand-tokens.json).
const NAVY = '#0F172A';
const PAPER = '#F6F1E8';
const LIME = '#C1FF72';

// Own family names, so an app's other font declarations never collide with these.
const SORA = 'SchoodCardSora';
const MANROPE = 'SchoodCardManrope';

let fontsReady: Promise<void> | null = null;
const loadFonts = (): Promise<void> => {
  if (fontsReady) return fontsReady;
  fontsReady = (async () => {
    if (typeof document === 'undefined' || typeof FontFace === 'undefined' || !document.fonts) return;
    const faces = [
      new FontFace(SORA, `url(${JSON.stringify(soraUrl)})`, { weight: '100 800' }),
      new FontFace(MANROPE, `url(${JSON.stringify(manropeUrl)})`, { weight: '200 800' }),
    ];
    await Promise.race([
      Promise.all(faces.map(async (face) => { document.fonts.add(await face.load()); })).catch(() => undefined),
      new Promise((resolve) => setTimeout(resolve, 2500)),
    ]);
  })();
  return fontsReady;
};

/** Sora has no Cyrillic, so Russian headlines use Manrope ExtraBold (brand typography rule). */
const headingFont = (text: string, size: number): string =>
  /[Ѐ-ӿ]/.test(text) ? `800 ${size}px ${MANROPE}, sans-serif` : `700 ${size}px ${SORA}, ${MANROPE}, sans-serif`;

const loadImage = (src: string): Promise<HTMLImageElement | null> =>
  new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });

export type CardArt = {
  /** White outlined service signature (brand-materials/01-identity/services/*-white.png). */
  signatureSrc: string;
  /** Colour ribbon (brand-materials/04-graphic-assets/ribbon-colour.png). */
  ribbonSrc: string;
};

/** Draws the card and returns a PNG blob. */
export const renderResultCard = async (text: ResultCardText, format: ShareCardFormat, art: CardArt): Promise<Blob> => {
  const { width, height } = CARD_SIZES[format];
  const story = format === 'story';
  await loadFonts();
  const [signature, ribbon] = await Promise.all([loadImage(art.signatureSrc), loadImage(art.ribbonSrc)]);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not available');

  ctx.fillStyle = NAVY;
  ctx.fillRect(0, 0, width, height);

  const margin = 64;
  const contentWidth = width - margin * 2;

  // One supporting treatment: the ribbon crops off the right edge, clear of the text column.
  if (ribbon) {
    const ribbonWidth = story ? 760 : 560;
    const ribbonHeight = ribbonWidth * (ribbon.height / ribbon.width);
    ctx.drawImage(ribbon, width - ribbonWidth + 120, story ? 1100 : 640, ribbonWidth, ribbonHeight);
    ctx.fillStyle = NAVY;
    ctx.fillRect(0, story ? 1610 : 930, width, height);
  }

  // The logo keeps its recognition position and clear space (the Story master's top left).
  const logoTop = story ? 200 : 72;
  if (signature) {
    const logoWidth = story ? 440 : 360;
    ctx.drawImage(signature, margin - 12, logoTop, logoWidth, logoWidth * (signature.height / signature.width));
  }

  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = PAPER;
  ctx.globalAlpha = 0.85;
  ctx.font = `600 28px ${MANROPE}, sans-serif`;
  ctx.textAlign = 'right';
  ctx.fillText(text.label.toLocaleUpperCase().slice(0, 32), width - margin, logoTop + (story ? 72 : 60));
  ctx.textAlign = 'left';
  ctx.globalAlpha = 1;

  // The result, big, in lime.
  let bigSize = story ? 260 : 190;
  ctx.font = headingFont(text.big, bigSize);
  while (ctx.measureText(text.big).width > contentWidth && bigSize > 80) {
    bigSize -= 10;
    ctx.font = headingFont(text.big, bigSize);
  }
  ctx.fillStyle = LIME;
  const bigBaseline = story ? 700 : 420;
  ctx.fillText(text.big, margin - 6, bigBaseline);

  // Headline and supporting line in ivory.
  const headSize = story ? 88 : 66;
  ctx.font = headingFont(text.headline, headSize);
  ctx.fillStyle = PAPER;
  let y = bigBaseline + (story ? 150 : 110);
  for (const line of wrapLines((value) => ctx.measureText(value).width, text.headline, contentWidth, story ? 3 : 2)) {
    ctx.fillText(line, margin, y);
    y += Math.round(headSize * 1.14);
  }
  if (text.detail) {
    const detailSize = story ? 38 : 32;
    ctx.font = `400 ${detailSize}px ${MANROPE}, sans-serif`;
    ctx.globalAlpha = 0.9;
    y += story ? 20 : 4;
    // Narrower than the headline so the ribbon never runs through body text.
    for (const line of wrapLines((value) => ctx.measureText(value).width, text.detail, contentWidth - (story ? 180 : 260), story ? 3 : 2)) {
      ctx.fillText(line, margin, y);
      y += Math.round(detailSize * 1.4);
    }
    ctx.globalAlpha = 1;
  }

  // Lime rule and destination.
  const ruleY = story ? 1665 : 966;
  ctx.fillStyle = LIME;
  ctx.fillRect(margin, ruleY, contentWidth, 3);
  ctx.fillStyle = PAPER;
  ctx.font = `400 34px ${MANROPE}, sans-serif`;
  ctx.fillText(text.site, margin, ruleY + (story ? 62 : 56));

  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not create the image'))), 'image/png');
  });
};
