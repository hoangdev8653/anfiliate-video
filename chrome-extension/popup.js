const button = document.querySelector("#import");
const status = document.querySelector("#status");

function setStatus(message, type = "") {
  status.textContent = message;
  status.className = type;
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
    const extracted = await chrome.tabs.sendMessage(tab.id, { type: "EXTRACT_PRODUCT" });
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
