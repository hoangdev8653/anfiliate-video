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

function originalShopeeImage(image) {
  const fromSrcset = image.getAttribute("srcset")?.split(",").map((item) => item.trim().split(/\s+/)[0]).find(Boolean);
  const source = image.getAttribute("data-src") || image.getAttribute("data-original") || fromSrcset || image.currentSrc || image.src || "";
  try {
    const url = new URL(source);
    url.search = "";
    url.pathname = url.pathname.replace(/_tn(?=\.[a-z]+$|$)/i, "");
    return url.toString();
  } catch {
    return source;
  }
}

function bestProductImage() {
  const images = [...document.images]
    .map((image) => {
      const box = image.getBoundingClientRect();
      return { src: originalShopeeImage(image), width: box.width, height: box.height, area: box.width * box.height };
    })
    .filter(({ src }) => src.startsWith("http") && !/logo|icon|avatar|voucher|banner/i.test(src));
  const galleryImage = images.filter(({ width, height }) => width >= 220 && height >= 220).sort((left, right) => right.area - left.area)[0];
  return galleryImage?.src || images.sort((left, right) => right.area - left.area)[0]?.src || metaContent(["og:image", "twitter:image"]);
}

function selectedVariant() {
  const selected = document.querySelector('[aria-pressed="true"], [class*="selected" i], [class*="active" i]');
  return selected?.textContent?.replace(/\s+/g, " ").trim() || "";
}

function extractProduct() {
  const name = metaContent(["og:title", "twitter:title"]) || textFrom(["h1", '[data-sqe="name"]']);
  const visiblePrice = textFrom(['[data-sqe="price"]', '[class*="price" i]']);
  const price = visiblePrice.match(/(?:₫|đ)?\s?[\d.,]+\s?(?:₫|đ)/)?.[0] || visiblePrice.match(/[\d.,]+/)?.[0] || "";
  const gallery = [...new Set([...document.images]
    .map((image) => {
      const box = image.getBoundingClientRect();
      return { src: originalShopeeImage(image), width: box.width, height: box.height, area: box.width * box.height };
    })
    .filter(({ src, width, height }) => src.startsWith("http") && width >= 45 && height >= 45 && !/logo|icon|avatar|voucher|banner/i.test(src))
    .sort((left, right) => right.area - left.area)
    .map(({ src }) => src))].slice(0, 8);
  return { name, image: bestProductImage(), images: gallery, price, variant: selectedVariant(), sourceUrl: location.href };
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
