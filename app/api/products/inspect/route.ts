import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type ProductMetadata = {
  name: string;
  image: string;
  price?: string;
  currency?: string;
  sourceUrl: string;
};

const MAX_REDIRECTS = 5;
const MAX_HTML_LENGTH = 1_500_000;

function isShopeeHost(hostname: string) {
  const host = hostname.toLowerCase();
  return host === "shopee.vn" || host.endsWith(".shopee.vn");
}

function decodeHtml(value: string) {
  return value
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function metaContent(html: string, key: string) {
  const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const patterns = [
    new RegExp(`<meta[^>]+(?:property|name)=["']${escapedKey}["'][^>]+content=["']([^"']+)["'][^>]*>`, "i"),
    new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${escapedKey}["'][^>]*>`, "i")
  ];
  for (const pattern of patterns) {
    const match = html.match(pattern);
    if (match?.[1]) return decodeHtml(match[1]);
  }
  return undefined;
}

function jsonLdProduct(html: string): Partial<ProductMetadata> {
  const scripts = html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);
  for (const script of scripts) {
    try {
      const value = JSON.parse(script[1]);
      const entries = Array.isArray(value) ? value : [value, ...(value["@graph"] ?? [])];
      const product = entries.find((entry) => entry?.["@type"] === "Product" || entry?.["@type"]?.includes?.("Product"));
      if (!product) continue;
      const offer = Array.isArray(product.offers) ? product.offers[0] : product.offers;
      const image = Array.isArray(product.image) ? product.image[0] : product.image;
      return { name: product.name, image, price: offer?.price?.toString(), currency: offer?.priceCurrency };
    } catch {
      // A malformed schema must not prevent the remaining metadata fallbacks.
    }
  }
  return {};
}

async function resolveProductUrl(input: URL) {
  let current = input;
  for (let index = 0; index <= MAX_REDIRECTS; index += 1) {
    if (!isShopeeHost(current.hostname)) throw new Error("Chỉ hỗ trợ link Shopee hoặc affiliate Shopee.");
    const response = await fetch(current, {
      redirect: "manual",
      headers: { "user-agent": "Mozilla/5.0 (compatible; StyloProductReader/0.1)", accept: "text/html,application/xhtml+xml" }
    });
    if (![301, 302, 303, 307, 308].includes(response.status)) return { response, url: current };
    const location = response.headers.get("location");
    if (!location) throw new Error("Link chuyển hướng không hợp lệ.");
    current = new URL(location, current);
  }
  throw new Error("Link có quá nhiều lần chuyển hướng.");
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    if (typeof body?.url !== "string" || body.url.length > 2048) {
      return NextResponse.json({ error: "Link sản phẩm không hợp lệ." }, { status: 400 });
    }
    const input = new URL(body.url.trim());
    if (input.protocol !== "https:" || !isShopeeHost(input.hostname)) {
      return NextResponse.json({ error: "Hãy dùng link Shopee hoặc affiliate Shopee HTTPS." }, { status: 400 });
    }

    const { response, url } = await resolveProductUrl(input);
    if (!response.ok) throw new Error("Shopee không trả về trang sản phẩm lúc này.");
    const html = (await response.text()).slice(0, MAX_HTML_LENGTH);
    const schema = jsonLdProduct(html);
    const name = schema.name ?? metaContent(html, "og:title") ?? metaContent(html, "twitter:title");
    const image = schema.image ?? metaContent(html, "og:image") ?? metaContent(html, "twitter:image");
    const price = schema.price ?? metaContent(html, "product:price:amount");
    const currency = schema.currency ?? metaContent(html, "product:price:currency") ?? "VND";

    if (!name || !image) {
      return NextResponse.json({ error: "Không đọc được thông tin sản phẩm. Hãy thử lại sau hoặc dùng link sản phẩm đầy đủ từ Shopee." }, { status: 422 });
    }
    return NextResponse.json({ product: { name, image, price, currency, sourceUrl: url.toString() } satisfies ProductMetadata });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Không thể đọc link sản phẩm.";
    return NextResponse.json({ error: message }, { status: 422 });
  }
}
