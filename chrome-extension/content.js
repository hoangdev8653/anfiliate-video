function textFrom(selectors) {
  for (const selector of selectors) {
    const value = document.querySelector(selector)?.textContent?.replace(/\s+/g, " ").trim();
    if (value) return value;
  }
  return "";
}

function metaContent(keys) {
  for (const key of keys) {
    const value = document.querySelector(`meta[property="${key}"], meta[name="${key}"]`)?.getAttribute("content");
    if (value) return value;
  }
  return "";
}

function bestProductImage() {
  const openGraphImage = metaContent(["og:image", "twitter:image"]);
  if (openGraphImage) return openGraphImage;

  const images = [...document.images]
    .map((image) => ({ src: image.currentSrc || image.src, area: image.naturalWidth * image.naturalHeight }))
    .filter(({ src, area }) => src.startsWith("http") && area > 40_000 && !/logo|icon|avatar/i.test(src))
    .sort((left, right) => right.area - left.area);
  return images[0]?.src || "";
}

function selectedVariant() {
  const selected = document.querySelector('[aria-pressed="true"], [class*="selected" i], [class*="active" i]');
  return selected?.textContent?.replace(/\s+/g, " ").trim() || "";
}

function extractProduct() {
  const name = metaContent(["og:title", "twitter:title"]) || textFrom(["h1", '[data-sqe="name"]']);
  const visiblePrice = textFrom(['[data-sqe="price"]', '[class*="price" i]']);
  const price = visiblePrice.match(/(?:₫|đ)?\s?[\d.,]+\s?(?:₫|đ)/)?.[0] || visiblePrice.match(/[\d.,]+/)?.[0] || "";
  return { name, image: bestProductImage(), price, variant: selectedVariant(), sourceUrl: location.href };
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== "EXTRACT_PRODUCT") return;
  const product = extractProduct();
  if (!product.name || !product.image) {
    sendResponse({ ok: false, error: "Không tìm thấy tên hoặc ảnh sản phẩm trên trang này. Hãy tải lại trang Shopee rồi thử lại." });
    return;
  }
  sendResponse({ ok: true, product });
});
