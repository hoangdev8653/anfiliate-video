const button = document.querySelector("#import");
const status = document.querySelector("#status");

function setStatus(message, type = "") {
  status.textContent = message;
  status.className = type;
}

function originalShopeeImage(image) {
  const fromSrcset = largestSrcsetSource(image.getAttribute("srcset"));
  // Shopee leaves data-src at thumbnail resolution after the full image loads.
  const source = image.currentSrc || image.src || fromSrcset || image.getAttribute("data-original") || image.getAttribute("data-src") || "";
  try {
    const url = new URL(source);
    // Shopee commonly appends thumbnail/resize transforms to the same source.
    url.search = "";
    url.pathname = url.pathname.replace(/_tn(?=\.[a-z]+$|$)/i, "");
    url.pathname = url.pathname.replace(/@resize_[^/]+$/i, "");
    return url.toString();
  } catch {
    return source;
  }
}

function largestSrcsetSource(srcset) {
  if (!srcset) return "";
  return srcset
    .split(",")
    .map((item) => {
      const [url, descriptor] = item.trim().split(/\s+/);
      return { url, size: Number.parseInt(descriptor, 10) || 0 };
    })
    .sort((left, right) => right.size - left.size)[0]?.url || "";
}

async function extractProductFromPage() {
  const clean = (value) => value?.replace(/\s+/g, " ").trim() || "";
  const largestSrcsetSource = (srcset) => {
    if (!srcset) return "";
    return srcset
      .split(",")
      .map((item) => {
        const [url, descriptor] = item.trim().split(/\s+/);
        return { url, size: Number.parseInt(descriptor, 10) || 0 };
      })
      .sort((left, right) => right.size - left.size)[0]?.url || "";
  };
  const original = (image) => {
    const fromSrcset = largestSrcsetSource(image.getAttribute("srcset"));
    const source = image.currentSrc || image.src || fromSrcset || image.getAttribute("data-original") || image.getAttribute("data-src") || "";
    try {
      const url = new URL(source);
      url.search = "";
      url.pathname = url.pathname.replace(/_tn(?=\.[a-z]+$|$)/i, "");
      url.pathname = url.pathname.replace(/@resize_[^/]+$/i, "");
      return url.toString();
    } catch { return source; }
  };
  const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));
  const meta = (keys) => {
    for (const key of keys) {
      const value = document.querySelector(`meta[property="${key}"], meta[name="${key}"]`)?.getAttribute("content");
      if (value) return value;
    }
    return "";
  };
  const text = (selectors) => {
    for (const selector of selectors) {
      const value = clean(document.querySelector(selector)?.textContent);
      if (value) return value;
    }
    return "";
  };
  const images = [...document.images]
    .map((image) => {
      const box = image.getBoundingClientRect();
      return { element: image, src: original(image), width: box.width, height: box.height, area: box.width * box.height };
    })
    .filter(({ src }) => src.startsWith("http") && !/logo|icon|avatar|voucher|banner/i.test(src));
  const getMainImage = () => [...document.images]
    .map((image) => {
      const box = image.getBoundingClientRect();
      return { src: original(image), width: box.width, height: box.height, area: box.width * box.height };
    })
    .filter(({ src, width, height }) => src.startsWith("http") && width >= 220 && height >= 220 && !/logo|icon|avatar|voucher|banner/i.test(src))
    .sort((left, right) => right.area - left.area)[0]?.src || "";
  const galleryImage = getMainImage();
  const fallbackImage = galleryImage || images
    .filter(({ width, height }) => width >= 220 && height >= 220)
    .sort((left, right) => right.area - left.area)[0]?.src || "";
  // Different Shopee layouts use 40px, 56px, or 80px thumbnails. Keep every
  // plausible gallery image as a fallback instead of relying only on a
  // programmatic click to update the main carousel image.
  const thumbnails = images.filter(({ width, height }) => width >= 24 && height >= 24 && width <= 220 && height <= 220);
  const gallery = [...new Set([
    fallbackImage,
    ...thumbnails.map(({ src }) => src)
  ].filter(Boolean))];
  for (const thumbnail of thumbnails.slice(0, 8)) {
    const target = thumbnail.element.closest("button, [role='button'], a") || thumbnail.element.parentElement || thumbnail.element;
    thumbnail.element.scrollIntoView({ block: "nearest", inline: "nearest" });
    thumbnail.element.click();
    if (target !== thumbnail.element) target.click();
    for (const eventName of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"]) {
      target.dispatchEvent(new MouseEvent(eventName, { bubbles: true, cancelable: true, view: window }));
    }
    await wait(900);
    const fullImage = getMainImage();
    if (fullImage && !gallery.includes(fullImage)) gallery.push(fullImage);
  }
  const visiblePrice = text(['[data-sqe="price"]', '[class*="price" i]']);
  const price = visiblePrice.match(/(?:₫|đ)?\s?[\d.,]+\s?(?:₫|đ)/)?.[0] || visiblePrice.match(/[\d.,]+/)?.[0] || "";
  const variant = clean(document.querySelector('[aria-pressed="true"], [class*="selected" i], [class*="active" i]')?.textContent);
  return {
    name: meta(["og:title", "twitter:title"]) || text(["h1", '[data-sqe="name"]']),
    // Shopee's og:image is often a contact-sheet collage. Prefer the largest
    // image actually rendered in the product gallery.
    image: gallery[0] || fallbackImage || meta(["og:image", "twitter:image"]),
    images: gallery.slice(0, 8),
    price,
    variant,
    sourceUrl: location.href
  };
}

async function extractFromTab(tabId) {
  const [injection] = await chrome.scripting.executeScript({
    target: { tabId },
    func: extractProductFromPage
  });
  const product = injection?.result;
  if (!product?.name || !product?.image) return { ok: false, error: "Không tìm thấy tên hoặc ảnh sản phẩm. Hãy mở đúng trang chi tiết sản phẩm Shopee rồi thử lại." };
  return { ok: true, product };
}

button.addEventListener("click", async () => {
  button.disabled = true;
  setStatus("Đang đọc trang sản phẩm…");
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url?.includes("shopee.vn")) {
    setStatus("Hãy mở trang sản phẩm Shopee trước.", "error");
    button.disabled = false;
    return;
  }

  try {
    const extracted = await extractFromTab(tab.id);
    if (!extracted?.ok) throw new Error(extracted?.error || "Không đọc được sản phẩm.");
    const saved = await chrome.runtime.sendMessage({ type: "SAVE_PRODUCT", product: extracted.product });
    if (!saved?.ok) throw new Error(saved?.error || "Không gửi được sang Stylo.");
    setStatus("Đã nhập. Đang mở Stylo…", "success");
    chrome.runtime.sendMessage({ type: "OPEN_STYLO" });
  } catch (error) {
    setStatus(error instanceof Error ? error.message : "Không thể nhập sản phẩm.", "error");
    button.disabled = false;
  }
});
