"use client";

import { FormEvent, useEffect, useState } from "react";

type Model = {
  id: string;
  image: string;
};

type Product = {
  name: string;
  image: string;
  images?: string[];
  gallery?: Array<{ image: string; label: "model" | "product" | "qr" | "promotion" | "info" | "video" | "unknown"; confidence: number }>;
  price?: string;
  currency?: string;
  variant?: string;
  sourceUrl: string;
};

const models: Model[] = [
  { id: "model-01", image: "/models/model-01.png" },
  { id: "model-02", image: "/models/model-02.png" },
  { id: "model-03", image: "/models/model-03.png" }
];

const previewScenes = [
  "Buổi sáng thư giãn",
  "Đọc sách cuối ngày",
  "Không gian nghỉ ngơi ấm áp",
  "Khoảnh khắc tại nhà",
  "Cận cảnh chất liệu",
  "Kết video nhẹ nhàng"
];

function isShopeeUrl(value: string) {
  try {
    const host = new URL(value).hostname.toLowerCase();
    return host.includes("shopee") || host === "s.shopee.vn";
  } catch {
    return false;
  }
}

export default function Home() {
  const [link, setLink] = useState("");
  const [linkError, setLinkError] = useState("");
  const [product, setProduct] = useState<Product | null>(null);
  const [isLoadingProduct, setIsLoadingProduct] = useState(false);
  const [modelId, setModelId] = useState(models[0].id);
  const [outfitCount, setOutfitCount] = useState(3);
  const [submitted, setSubmitted] = useState(false);
  const [screen, setScreen] = useState<"brief" | "product" | "images">("brief");
  const [productCutout, setProductCutout] = useState("");
  const [uploadingCutout, setUploadingCutout] = useState(false);
  const [isCuttingGarment, setIsCuttingGarment] = useState(false);
  const [cutoutNotice, setCutoutNotice] = useState("");
  const [selectedGalleryImages, setSelectedGalleryImages] = useState<string[]>([]);
  const [isolatedGalleryImages, setIsolatedGalleryImages] = useState<string[]>([]);
  const [isIsolatingPeople, setIsIsolatingPeople] = useState(false);
  const [isolationError, setIsolationError] = useState("");
  const [generatedImages, setGeneratedImages] = useState<Record<number, string>>({});
  const [uploadingScene, setUploadingScene] = useState<number | null>(null);
  const [uploadError, setUploadError] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [isRendering, setIsRendering] = useState(false);
  const [renderError, setRenderError] = useState("");
  const [isFaceSwapping, setIsFaceSwapping] = useState(false);
  const [faceSwapError, setFaceSwapError] = useState("");
  const productReady = product !== null;
  const selectedModel = models.find((model) => model.id === modelId) ?? models[0];

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("import") !== "latest") return;
    fetch("/api/products/import")
      .then(async (response) => {
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error);
        setProduct(payload.product as Product);
        setLink(payload.product.sourceUrl);
      })
      .catch((error: unknown) => setLinkError(error instanceof Error ? error.message : "Không thể nhận sản phẩm từ extension."));
  }, []);

  async function inspectLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isShopeeUrl(link.trim())) {
      setProduct(null);
      setLinkError("Hãy dán link sản phẩm Shopee hoặc link affiliate Shopee hợp lệ.");
      return;
    }
    setIsLoadingProduct(true);
    setLinkError("");
    setSubmitted(false);
    setProduct(null);
    try {
      const response = await fetch("/api/products/inspect", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: link.trim() })
      });
      const payload = await response.json();
      if (!response.ok || !payload.product) throw new Error(payload.error ?? "Không thể đọc thông tin sản phẩm.");
      setProduct(payload.product as Product);
    } catch (error) {
      setLinkError(error instanceof Error ? error.message : "Không thể đọc thông tin sản phẩm.");
    } finally {
      setIsLoadingProduct(false);
    }
  }

  function createBrief() {
    setSubmitted(true);
    setScreen("brief");
  }

  async function uploadScene(index: number, file?: File) {
    if (!file) return;
    setUploadingScene(index);
    setUploadError("");
    try {
      const formData = new FormData();
      formData.append("image", file);
      const response = await fetch("/api/uploads", { method: "POST", body: formData });
      const payload = await response.json();
      if (!response.ok || !payload.imageUrl) throw new Error(payload.error ?? "Không thể tải ảnh lên.");
      setGeneratedImages((current) => ({ ...current, [index]: payload.imageUrl }));
      setVideoUrl("");
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : "Không thể tải ảnh lên.");
    } finally {
      setUploadingScene(null);
    }
  }

  async function uploadProductCutout(file?: File) {
    if (!file) return;
    setUploadingCutout(true);
    setUploadError("");
    try {
      const formData = new FormData();
      formData.append("image", file);
      const response = await fetch("/api/uploads", { method: "POST", body: formData });
      const payload = await response.json();
      if (!response.ok || !payload.imageUrl) throw new Error(payload.error ?? "Không thể tải ảnh sản phẩm lên.");
      setProductCutout(payload.imageUrl);
      setCutoutNotice("");
      setVideoUrl("");
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : "Không thể tải ảnh sản phẩm lên.");
    } finally {
      setUploadingCutout(false);
    }
  }

  async function cutOutGarment() {
    if (!product || isCuttingGarment) return;
    setIsCuttingGarment(true);
    setUploadError("");
    try {
      const response = await fetch("/api/products/cutout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ images: product.images?.length ? product.images : [product.image] })
      });
      const payload = await response.json();
      if (!response.ok || !payload.imageUrl) throw new Error(payload.error ?? "Không thể tách quần áo.");
      setProductCutout(payload.imageUrl);
      setCutoutNotice(payload.sourceCount > 1 ? `Đã tự chọn 1 ảnh tốt nhất từ ${payload.sourceCount} ảnh gallery.` : "Đã tách từ ảnh sản phẩm hiện có.");
      setVideoUrl("");
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : "Không thể tách quần áo.");
    } finally {
      setIsCuttingGarment(false);
    }
  }

  async function renderVideo() {
    const images = previewScenes.slice(0, outfitCount).map((_scene, index) => generatedImages[index]);
    if (images.some((image) => !image) || isRendering) return;
    setIsRendering(true);
    setRenderError("");
    try {
      const response = await fetch("/api/videos/render", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          images,
          captions: previewScenes.slice(0, outfitCount),
          productImage: productCutout || product?.image
        })
      });
      const payload = await response.json();
      if (!response.ok || !payload.videoUrl) throw new Error(payload.error ?? "Không thể tạo video.");
      setVideoUrl(payload.videoUrl);
    } catch (error) {
      setRenderError(error instanceof Error ? error.message : "Không thể tạo video.");
    } finally {
      setIsRendering(false);
    }
  }

  async function replaceFaces() {
    const images = previewScenes.slice(0, outfitCount).map((_scene, index) => generatedImages[index]);
    if (images.some((image) => !image) || isFaceSwapping) return;
    setIsFaceSwapping(true); setFaceSwapError("");
    try {
      const response = await fetch("/api/faces/swap", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ images, modelId }) });
      const payload = await response.json();
      if (!response.ok || !Array.isArray(payload.images)) throw new Error(payload.error ?? "Không thể thay mặt.");
      setGeneratedImages(Object.fromEntries(payload.images.map((image: string, index: number) => [index, image])));
      setVideoUrl("");
    } catch (error) { setFaceSwapError(error instanceof Error ? error.message : "Không thể thay mặt."); }
    finally { setIsFaceSwapping(false); }
  }

  function toggleGalleryImage(image: string) {
    setSelectedGalleryImages((current) => current.includes(image) ? current.filter((item) => item !== image) : [...current, image].slice(0, 6));
  }

  function continueWithGalleryImages() {
    if (!selectedGalleryImages.length) return;
    setGeneratedImages(Object.fromEntries(selectedGalleryImages.map((image, index) => [index, image])));
    setOutfitCount(selectedGalleryImages.length);
    setVideoUrl("");
    setScreen("images");
  }

  async function isolateSelectedPeople() {
    if (!selectedGalleryImages.length || selectedGalleryImages.length > 3 || isIsolatingPeople) return;
    setIsIsolatingPeople(true);
    setIsolationError("");
    try {
      const response = await fetch("/api/images/isolate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ images: selectedGalleryImages })
      });
      const payload = await response.json();
      if (!response.ok || !Array.isArray(payload.images) || !payload.images.length) throw new Error(payload.error ?? "Không thể tách người mẫu.");
      setIsolatedGalleryImages(payload.images);
      setSelectedGalleryImages(payload.images.slice(0, 6));
    } catch (error) {
      setIsolationError(error instanceof Error ? error.message : "Không thể tách người mẫu và nền.");
    } finally {
      setIsIsolatingPeople(false);
    }
  }

  if (screen === "product" && product) {
    const allGallery = product.gallery ?? (product.images?.map((image) => ({ image, label: "unknown" as const, confidence: 0 })) ?? [{ image: product.image, label: "unknown" as const, confidence: 0 }]);
    const galleryImages = allGallery.filter((asset) => asset.label === "model" || asset.label === "product" || asset.label === "unknown").map((asset) => asset.image);
    const skippedCount = allGallery.length - galleryImages.length;
    const displayGalleryImages = [...galleryImages, ...isolatedGalleryImages];
    return (
      <main className="shell image-stage-shell">
        <header className="topbar">
          <button className="back-link" type="button" onClick={() => setScreen("brief")}>← Quay lại brief</button>
          <span className="stage">Chọn ảnh cho video</span>
          <span className="step-count">Bước 3 / 4</span>
        </header>
        <section className="image-stage-heading product-stage-heading">
          <p className="eyebrow">GALLERY SHOPEE</p>
          <h1>Chọn ảnh người mẫu<br />dùng trong video</h1>
          <p>Mỗi ảnh dưới đây là một file riêng từ gallery. Tick những ảnh người mẫu đang mặc sản phẩm mà bạn muốn đưa vào video; các ảnh không tick sẽ bị bỏ qua.</p>
          {skippedCount > 0 && <p className="gallery-filter-note">Đã tự ẩn {skippedCount} ảnh QR, khuyến mãi, bảng chữ hoặc thumbnail video.</p>}
        </section>
        <section className="face-choice" aria-label="Chọn khuôn mặt người mẫu">
          <div><p className="eyebrow">KHUÔN MẶT DÙNG CHO AI</p><h2>Chọn một người mẫu</h2><p>Ảnh đã chọn sẽ dùng ở bước thay khuôn mặt tiếp theo.</p></div>
          <div className="face-choice-grid">{models.map((model) => <button key={model.id} className={model.id === modelId ? "face-choice-card selected" : "face-choice-card"} type="button" onClick={() => setModelId(model.id)} aria-label="Chọn khuôn mặt người mẫu"><img src={model.image} alt="" /></button>)}</div>
        </section>
        <section className="gallery-select-grid" aria-label="Các ảnh gallery sản phẩm">
          {displayGalleryImages.map((image, index) => {
            const selected = selectedGalleryImages.includes(image);
            return <button key={image} type="button" className={selected ? "gallery-select-card selected" : "gallery-select-card"} onClick={() => toggleGalleryImage(image)} aria-pressed={selected}>
              <img src={image} alt={`Ảnh gallery ${index + 1}`} />
              <span className="gallery-check">{selected ? "✓ Dùng trong video" : "Tick để dùng"}</span>
            </button>;
          })}
        </section>
        <section className="product-stage-footer">
          <button className="secondary-action" type="button" disabled={!selectedGalleryImages.length || selectedGalleryImages.length > 3 || isIsolatingPeople} onClick={isolateSelectedPeople}>{isIsolatingPeople ? "Đang tách người và nền…" : "Tách người & xóa nền (thử)"}</button>
          <span>{selectedGalleryImages.length ? `Đã chọn ${selectedGalleryImages.length} ảnh` : "Chưa chọn ảnh nào"}</span>
          <button className="primary-action proceed-button" type="button" disabled={!selectedGalleryImages.length} onClick={continueWithGalleryImages}>Tiếp tục với ảnh đã chọn →</button>
        </section>
      </main>
    );
  }

  if (screen === "product" && product) {
    return (
      <main className="shell image-stage-shell">
        <header className="topbar">
          <button className="back-link" type="button" onClick={() => setScreen("brief")}>← Quay lại brief</button>
          <span className="stage">Chuẩn bị sản phẩm</span>
          <span className="step-count">Bước 3 / 4</span>
        </header>
        <section className="image-stage-heading product-stage-heading">
          <p className="eyebrow">ẢNH SẢN PHẨM</p>
          <h1>Chọn ảnh quần áo<br />cho video</h1>
          <p>Ảnh Shopee có người mẫu chỉ dùng để đối chiếu. Hãy tải ảnh sản phẩm đã tách nền — chỉ giữ bộ quần áo — để video không lẫn người mẫu gốc.</p>
        </section>
        <section className="cutout-workspace">
          <article className="source-product-card">
            <p className="eyebrow">ẢNH TỪ SHOPEE</p>
            <img src={product.image} alt={product.name} />
            <h2>{product.name}</h2>
            <p>Ảnh tham chiếu từ trang sản phẩm. Mỗi ảnh gallery được lưu thành file riêng, không phải ảnh chụp màn hình.</p>
            {product.images && product.images.length > 1 && <div className="imported-gallery" aria-label="Ảnh gallery đã nhập">{product.images.map((image, index) => <img key={image} src={image} alt={`Ảnh sản phẩm ${index + 1}`} />)}</div>}
            <button className="auto-cut-button" type="button" disabled={isCuttingGarment} onClick={cutOutGarment}>{isCuttingGarment ? "Đang tách quần áo…" : "Tách quần áo tự động →"}</button>
          </article>
          <article className="cutout-card">
            <p className="eyebrow">ẢNH DÙNG TRONG VIDEO</p>
            <h2>Chỉ bộ quần áo</h2>
            {productCutout ? (
              <label className="cutout-preview">
                <img src={productCutout} alt="Sản phẩm đã tải lên" />
                <span>Thay ảnh tách nền</span>
                <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => uploadProductCutout(event.target.files?.[0])} />
              </label>
            ) : (
              <label className="cutout-dropzone">
                <b>{uploadingCutout ? "Đang tải…" : "↑"}</b>
                <strong>{uploadingCutout ? "Đang tải ảnh" : "Tải ảnh quần áo đã tách"}</strong>
                <small>Khuyên dùng PNG nền trong suốt · JPG/WebP cũng được · tối đa 12 MB</small>
                <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => uploadProductCutout(event.target.files?.[0])} />
              </label>
            )}
            {cutoutNotice && <p className="cutout-status">{cutoutNotice}</p>}
            <p className="cutout-helper">Không dùng ảnh có người, tay, điện thoại hoặc bối cảnh. Ảnh PNG nền trong suốt cho kết quả đẹp nhất.</p>
          </article>
        </section>
        {uploadError && <p className="generation-error" role="alert">{uploadError}</p>}
        <section className="product-stage-footer">
          <span>{productCutout ? "Đã chọn ảnh quần áo" : "Chờ ảnh sản phẩm đã tách"}</span>
          <button className="primary-action proceed-button" type="button" disabled={!productCutout || uploadingCutout || isCuttingGarment} onClick={() => setScreen("images")}>Tiếp tục chọn ảnh người mẫu →</button>
        </section>
      </main>
    );
  }

  if (screen === "images" && product) {
    return (
      <main className="shell image-stage-shell">
        <header className="topbar">
          <button className="back-link" type="button" onClick={() => setScreen("product")}>← Quay lại sản phẩm</button>
          <span className="stage">Tạo hình lookbook</span>
          <span className="step-count">Bước 3 / 3</span>
        </header>
        <section className="image-stage-heading">
          <p className="eyebrow">TẠO HÌNH</p>
          <h1>Tải {outfitCount} ảnh cho video</h1>
          <p>Thêm ảnh người mẫu đã mặc sản phẩm cho từng cảnh. Stylo sẽ dùng các ảnh này để ghép video sau khi bạn duyệt.</p>
        </section>
        <section className="generation-inputs" aria-label="Nguồn tạo hình">
          <div><img src={productCutout || product.image} alt={product.name} /><span>Quần áo đã tách</span></div>
          <div><img src={selectedModel.image} alt="Người mẫu đã chọn" /><span>Người mẫu đã chọn</span></div>
        </section>
        <section className="scene-grid" aria-label="Các hình sẽ tạo">
          {previewScenes.slice(0, outfitCount).map((scene, index) => (
            <article className="scene-card" key={scene}>
              <span className="scene-number">{String(index + 1).padStart(2, "0")}</span>
              {generatedImages[index] ? <label className="uploaded-scene"><img className="generated-scene" src={generatedImages[index]} alt={`${scene} — ảnh đã tải`} /><span>Thay ảnh</span><input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => uploadScene(index, event.target.files?.[0])} /></label> : <label className="scene-placeholder upload-scene"><span>{uploadingScene === index ? "…" : "↑"}</span><p>{uploadingScene === index ? "Đang tải ảnh" : "Bấm để tải ảnh"}</p><small>JPG, PNG hoặc WebP · tối đa 12 MB</small><input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => uploadScene(index, event.target.files?.[0])} /></label>}
              <h2>{scene}</h2>
              <p>Người mẫu mặc sản phẩm trong bối cảnh tự nhiên, phù hợp video dọc.</p>
            </article>
          ))}
        </section>
        <section className="generation-note"><span>ẢNH ĐẦU VÀO</span><p>Bạn có thể thay từng ảnh bất kỳ lúc nào trước khi ghép video.</p></section>
        {uploadError && <p className="generation-error" role="alert">{uploadError}</p>}
        <section className="face-swap-panel"><div><p className="eyebrow">AI THAY MẶT</p><h2>Đồng nhất người mẫu</h2><p>Giữ nguyên trang phục và bối cảnh, thay khuôn mặt trong các ảnh đã chọn bằng người mẫu bạn đã chọn.</p></div><button className="primary-action render-button" type="button" disabled={isFaceSwapping || previewScenes.slice(0, outfitCount).some((_scene, index) => !generatedImages[index])} onClick={replaceFaces}>{isFaceSwapping ? "Đang thay mặt…" : "Thay mặt cho ảnh đã chọn →"}</button></section>
        {faceSwapError && <p className="generation-error" role="alert">{faceSwapError}</p>}
        <section className="render-panel">
          <div><p className="eyebrow">VIDEO</p><h2>Ghép video từ {outfitCount} ảnh</h2><p>Mỗi ảnh hiển thị 4 giây, theo thứ tự từ trái sang phải, kèm caption cảnh.</p></div>
          <button className="primary-action render-button" type="button" disabled={isRendering || previewScenes.slice(0, outfitCount).some((_scene, index) => !generatedImages[index])} onClick={renderVideo}>{isRendering ? "Đang ghép video…" : "Tạo video MP4 →"}</button>
        </section>
        {renderError && <p className="generation-error" role="alert">{renderError}</p>}
        {videoUrl && <section className="video-result"><video controls src={videoUrl} /><a className="secondary-action" href={videoUrl} download>Tải video MP4 ↓</a></section>}
      </main>
    );
  }

  return (
    <main className="shell">
      <header className="topbar">
        <a className="brand" href="#top" aria-label="Stylo trang chủ"><span>✦</span> Stylo</a>
        <span className="stage">Tạo video phối đồ</span>
        <span className="step-count">Bước 1 / 3</span>
      </header>

      <section className="intro" id="top">
        <p className="eyebrow">LOOKBOOK AFFILIATE</p>
        <h1>Một link sản phẩm.<br />Một video sẵn sàng để tạo.</h1>
        <p className="lede">Dán link Shopee hoặc affiliate. Stylo sẽ chuẩn bị brief phối đồ theo style lookbook bạn đã chọn.</p>
      </section>

      <section className="workflow" aria-label="Quy trình tạo video">
        <div className="step active"><b>01</b><span>Thêm sản phẩm</span></div>
        <div className={productReady ? "connector done" : "connector"} />
        <div className={productReady ? "step active" : "step"}><b>02</b><span>Chọn người mẫu</span></div>
        <div className={submitted ? "connector done" : "connector"} />
        <div className={submitted ? "step active" : "step"}><b>03</b><span>Tạo phối đồ</span></div>
      </section>

      <section className="workspace">
        <div className="panel link-panel">
          <div className="panel-heading">
            <div><p className="eyebrow">SẢN PHẨM CHÍNH</p><h2>Dán link Shopee</h2></div>
            <span className="pill">Chỉ cần 1 link</span>
          </div>
          <form onSubmit={inspectLink} noValidate>
            <label htmlFor="product-link">Link sản phẩm hoặc affiliate</label>
            <div className="link-input">
              <span aria-hidden="true">↗</span>
              <input id="product-link" value={link} onChange={(event) => setLink(event.target.value)} placeholder="https://shopee.vn/..." inputMode="url" />
              <button type="submit" disabled={isLoadingProduct}>{isLoadingProduct ? "Đang đọc…" : "Đọc sản phẩm"}</button>
            </div>
            {linkError && <p className="error" role="alert">{linkError}</p>}
          </form>
          <p className="helper">Chấp nhận link sản phẩm thông thường hoặc link affiliate. Link gốc sẽ được giữ lại cho CTA sau này.</p>

          {product && (
            <div className="product-preview" aria-live="polite">
              <img className="product-image" src={product.image} alt={product.name} />
              <div className="product-copy">
                <p className="demo-label">ĐÃ NHẬP TỪ TAB SHOPEE</p>
                <h3>{product.name}</h3>
                {product.price && <p className="price">{/[₫đ]/i.test(product.price) ? product.price : `${product.currency === "VND" ? "₫" : ""}${new Intl.NumberFormat("vi-VN").format(Number(product.price))}${product.currency && product.currency !== "VND" ? ` ${product.currency}` : ""}`}</p>}
                {product.variant && <p className="variant">Biến thể: {product.variant}</p>}
                <a className="source-link" href={product.sourceUrl} target="_blank" rel="noreferrer">Mở sản phẩm gốc ↗</a>
              </div>
              <span className="ready">Đã nhận link</span>
            </div>
          )}
        </div>

        <div className={productReady ? "panel model-panel" : "panel model-panel muted"} aria-disabled={!productReady}>
          <div className="panel-heading"><div><p className="eyebrow">NGƯỜI MẪU</p><h2>Chọn một gương mặt</h2></div><span className="pill">Giữ nhất quán</span></div>
          <p className="helper model-help">Người mẫu được giữ cố định trong toàn bộ video; chỉ outfit và dáng đứng thay đổi.</p>
          <div className="model-grid">
            {models.map((model) => (
              <button key={model.id} type="button" disabled={!productReady} onClick={() => setModelId(model.id)} className={model.id === modelId ? "model-card chosen" : "model-card"} aria-pressed={model.id === modelId} aria-label="Chọn người mẫu">
                <img src={model.image} alt="" />
              </button>
            ))}
          </div>
        </div>

        <div className={productReady ? "panel options-panel" : "panel options-panel muted"} aria-disabled={!productReady}>
          <div className="panel-heading"><div><p className="eyebrow">VIDEO</p><h2>Chọn số phối đồ</h2></div><span className="duration">~ {outfitCount === 3 ? "12–15" : "20–25"} giây</span></div>
          <div className="segmented" role="group" aria-label="Số phối đồ">
            {[3, 6].map((count) => <button disabled={!productReady} type="button" className={outfitCount === count ? "selected" : ""} key={count} onClick={() => setOutfitCount(count)}>{count} phối đồ</button>)}
          </div>
          <p className="helper">AI tự chọn các món phụ để minh hoạ phong cách. Chỉ sản phẩm từ link được gắn CTA affiliate.</p>
          <button type="button" disabled={!productReady} className="primary-action" onClick={createBrief}>Tạo brief video <span>→</span></button>
        </div>
      </section>

      {submitted && (
        <section className="brief" aria-live="polite">
          <div><p className="eyebrow">BRIEF ĐÃ SẴN SÀNG</p><h2>Lookbook {outfitCount} phối đồ</h2><p>Bước tiếp theo là tạo ảnh từng set và duyệt trước khi render video.</p></div>
          <div className="outfit-list">{previewScenes.slice(0, outfitCount).map((scene, index) => <span key={scene}><b>{String(index + 1).padStart(2, "0")}</b>{scene}</span>)}</div>
          <button className="secondary-action" type="button" onClick={() => setScreen("product")}>Chuẩn bị ảnh sản phẩm →</button>
        </section>
      )}
    </main>
  );
}
