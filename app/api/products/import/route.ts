import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export type ImportedProduct = {
  name: string;
  image: string;
  images?: string[];
  gallery?: GalleryAsset[];
  price?: string;
  variant?: string;
  sourceUrl: string;
};

type GalleryAsset = { image: string; label: "model" | "product" | "qr" | "promotion" | "info" | "video" | "unknown"; confidence: number };

const importDirectory = path.join(process.cwd(), "public", "imports");
const classifierPath = path.join(process.cwd(), "scripts", "classify_gallery.py");

let latestProduct: ImportedProduct | null = null;

const corsHeaders = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "content-type"
};

function response(body: object, status = 200) {
  return NextResponse.json(body, { status, headers: corsHeaders });
}

async function saveGalleryImage(imageUrl: string, index: number) {
  const image = new URL(imageUrl);
  if (image.protocol !== "https:") throw new Error("Image URL must use HTTPS.");
  // Shopee stores resize instructions in the path (not only in the query),
  // e.g. `file/id@resize_w=100,h=100`. Fetch the original CDN asset instead.
  image.search = "";
  image.pathname = image.pathname
    .replace(/_tn(?=\.[a-z]+$|$)/i, "")
    .replace(/@resize_[^/]+$/i, "");
  const remote = await fetch(image, {
    headers: {
      "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36",
      accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
      referer: "https://shopee.vn/"
    }
  });
  const contentType = remote.headers.get("content-type") || "";
  if (!remote.ok || !contentType.startsWith("image/")) throw new Error("Image fetch failed.");
  const bytes = Buffer.from(await remote.arrayBuffer());
  if (!bytes.length || bytes.length > 12 * 1024 * 1024) throw new Error("Image is empty or too large.");
  const extension = contentType.includes("png") ? "png" : contentType.includes("webp") ? "webp" : "jpg";
  const fileName = `${Date.now()}-${index}-${randomUUID()}.${extension}`;
  await writeFile(path.join(importDirectory, fileName), bytes);
  return { image: `/imports/${fileName}`, fullPath: path.join(importDirectory, fileName) };
}

function classifyGallery(paths: string[]) {
  return new Promise<Array<{ label: GalleryAsset["label"]; confidence: number }>>((resolve, reject) => {
    const child = spawn("python", [classifierPath, ...paths], { windowsHide: true });
    let output = "";
    let errors = "";
    child.stdout.on("data", (chunk: Buffer) => { output += chunk.toString(); });
    child.stderr.on("data", (chunk: Buffer) => { errors += chunk.toString(); });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code !== 0) return reject(new Error(errors || "Gallery classifier failed."));
      try { resolve(JSON.parse(output) as Array<{ label: GalleryAsset["label"]; confidence: number }>); } catch { reject(new Error("Gallery classifier returned invalid data.")); }
    });
  });
}

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: corsHeaders });
}

export function GET() {
  return latestProduct ? response({ product: latestProduct }) : response({ error: "Chưa có sản phẩm nào được nhập từ extension." }, 404);
}

export function DELETE() {
  latestProduct = null;
  return response({ ok: true });
}

export async function POST(request: Request) {
  try {
    const product = (await request.json()) as ImportedProduct;
    const sourceUrl = new URL(product.sourceUrl);
    if (!sourceUrl.hostname.endsWith("shopee.vn") || !product.name || !product.image) {
      return response({ error: "Dữ liệu sản phẩm không hợp lệ." }, 400);
    }
    const imageUrls = [...new Set([product.image, ...(Array.isArray(product.images) ? product.images : [])]
      .filter((image): image is string => typeof image === "string" && /^https:\/\//.test(image)))].slice(0, 8);
    await mkdir(importDirectory, { recursive: true });
    const downloads = (await Promise.all(imageUrls.map((image, index) => saveGalleryImage(image, index).catch(() => null)))).filter((image): image is { image: string; fullPath: string } => Boolean(image));
    let labels: Array<{ label: GalleryAsset["label"]; confidence: number }> = [];
    try { labels = await classifyGallery(downloads.map((download) => download.fullPath)); } catch { labels = downloads.map(() => ({ label: "unknown", confidence: 0 })); }
    const gallery = downloads.map((download, index) => ({ image: download.image, label: labels[index]?.label ?? "unknown", confidence: labels[index]?.confidence ?? 0 }));
    const usable = gallery.filter((asset) => asset.label === "model" || asset.label === "product" || asset.label === "unknown");
    latestProduct = {
      name: product.name.slice(0, 500),
      image: usable[0]?.image || gallery[0]?.image || product.image,
      images: gallery.map((asset) => asset.image),
      gallery,
      price: product.price?.slice(0, 80),
      variant: product.variant?.slice(0, 160),
      sourceUrl: sourceUrl.toString()
    };
    return response({ product: latestProduct });
  } catch {
    return response({ error: "Dữ liệu nhập không hợp lệ." }, 400);
  }
}
