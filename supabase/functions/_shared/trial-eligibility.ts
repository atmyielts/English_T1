// Which products a free trial can never apply to, whatever the platform settings say.
import { isExamBundleProductId } from "./product-bundles.ts";

type ProductLike = { metadata?: unknown } | null | undefined;
const metadataOf = (product: ProductLike): Record<string, unknown> => {
  const metadata = product?.metadata;
  return metadata && typeof metadata === "object" && !Array.isArray(metadata) ? metadata as Record<string, unknown> : {};
};

/** Hidden products (a company seat, retired services) are not on sale, so a trial of one cannot be on offer either. */
export const isHiddenProduct = (product: ProductLike): boolean => metadataOf(product).hidden === true;

/** Schood AI: every answer costs model money, and there is no free AI (docs/product/44_SCHOOD_AI.md). */
export const isSchoodAiProduct = (product: ProductLike): boolean => metadataOf(product).service === "schood-ai";

export const withoutBundleTrial = <T extends { trial_enabled: boolean }>(config: T, productId: string): T =>
  isExamBundleProductId(productId) ? { ...config, trial_enabled: false } : config;

/** No trial of hidden products or of Schood AI. */
export const withoutHiddenProductTrial = <T extends { trial_enabled: boolean }>(config: T, product: ProductLike): T =>
  isHiddenProduct(product) || isSchoodAiProduct(product) ? { ...config, trial_enabled: false } : config;
