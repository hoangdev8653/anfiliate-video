const STYLO_IMPORT_URL = "http://localhost:3002/api/products/import";
const STYLO_APP_URL = "http://localhost:3002/?import=latest";

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== "SAVE_PRODUCT") return;

  (async () => {
    await chrome.storage.local.set({ lastProduct: message.product });
    try {
      const response = await fetch(STYLO_IMPORT_URL, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(message.product)
      });
      if (!response.ok) throw new Error("Stylo chưa chạy ở cổng 3002.");
      sendResponse({ ok: true });
    } catch (error) {
      sendResponse({ ok: false, error: error instanceof Error ? error.message : "Không thể gửi sản phẩm sang Stylo." });
    }
  })();
  return true;
});

chrome.runtime.onMessage.addListener((message) => {
  if (message?.type === "OPEN_STYLO") chrome.tabs.create({ url: STYLO_APP_URL });
});
