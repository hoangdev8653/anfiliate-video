import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export type ImportedProduct = {
  name: string;
  image: string;
  price?: string;
  variant?: string;
  sourceUrl: string;
};

let latestProduct: ImportedProduct | null = null;

const corsHeaders = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "content-type"
};

function response(body: object, status = 200) {
  return NextResponse.json(body, { status, headers: corsHeaders });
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
    latestProduct = {
      name: product.name.slice(0, 500),
      image: product.image,
      price: product.price?.slice(0, 80),
      variant: product.variant?.slice(0, 160),
      sourceUrl: sourceUrl.toString()
    };
    return response({ product: latestProduct });
  } catch {
    return response({ error: "Dữ liệu nhập không hợp lệ." }, 400);
  }
}
