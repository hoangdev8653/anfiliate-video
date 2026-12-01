import { access, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const root = process.cwd();
const uploadDirectory = path.join(root, "public", "uploads");
const importDirectory = path.join(root, "public", "imports");
const scriptPath = path.join(root, "scripts", "garment_cutout.py");

function localUploadPath(imageUrl: string) {
  const directory = imageUrl.startsWith("/uploads/") ? uploadDirectory : imageUrl.startsWith("/imports/") ? importDirectory : null;
  if (!directory) return null;
  const fileName = path.basename(imageUrl);
  if (!/^[a-zA-Z0-9-]+\.(?:jpe?g|png|webp)$/i.test(fileName)) return null;
  return path.join(directory, fileName);
}

function runPython(args: string[]) {
  return new Promise<string>((resolve, reject) => {
    const child = spawn("python", args, { windowsHide: true });
    let stderr = "";
    let stdout = "";
    child.stderr.on("data", (chunk: Buffer) => { stderr += chunk.toString(); });
    child.stdout.on("data", (chunk: Buffer) => { stdout += chunk.toString(); });
    child.on("error", reject);
    child.on("close", (code) => code === 0 ? resolve(stdout) : reject(new Error(stderr || `Trình tách quần áo dừng với mã ${code}.`)));
  });
}

async function prepareSource(imageUrl: string, temporaryDirectory: string, index: number) {
  const uploaded = localUploadPath(imageUrl);
  if (uploaded) {
    await access(uploaded);
    return uploaded;
  }
  const url = new URL(imageUrl);
  if (url.protocol !== "https:") throw new Error("Ảnh sản phẩm không hợp lệ.");
  const response = await fetch(url, {
    headers: { "user-agent": "Mozilla/5.0", accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8", referer: "https://shopee.vn/" }
  });
  if (!response.ok || !(response.headers.get("content-type") || "").startsWith("image/")) throw new Error("Không thể tải ảnh sản phẩm từ Shopee.");
  const content = Buffer.from(await response.arrayBuffer());
  if (!content.length || content.length > 12 * 1024 * 1024) throw new Error("Ảnh sản phẩm quá lớn hoặc rỗng.");
  const sourcePath = path.join(temporaryDirectory, `source-${index}.jpg`);
  await writeFile(sourcePath, content);
  return sourcePath;
}

export async function POST(request: Request) {
  let temporaryDirectory: string | undefined;
  try {
    const { image, images } = await request.json() as { image?: unknown; images?: unknown };
    const requestedImages = Array.isArray(images) ? images.filter((value): value is string => typeof value === "string") : typeof image === "string" ? [image] : [];
    if (!requestedImages.length || requestedImages.length > 8) return NextResponse.json({ error: "Thiếu ảnh sản phẩm hợp lệ." }, { status: 400 });
    temporaryDirectory = await mkdtemp(path.join(os.tmpdir(), "stylo-cutout-"));
    const sourcePaths = await Promise.all(requestedImages.map((source, index) => prepareSource(source, temporaryDirectory!, index)));
    await mkdir(uploadDirectory, { recursive: true });
    const outputName = `${randomUUID()}.png`;
    const result = await runPython([scriptPath, path.join(uploadDirectory, outputName), ...sourcePaths]);
    const details = JSON.parse(result) as { selected?: number; count?: number };
    return NextResponse.json({ imageUrl: `/uploads/${outputName}`, sourceCount: details.count ?? sourcePaths.length, selectedIndex: details.selected ?? 0 });
  } catch (error) {
    console.error("Garment cutout failed", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Không thể tách quần áo." }, { status: 500 });
  } finally {
    if (temporaryDirectory) await rm(temporaryDirectory, { recursive: true, force: true });
  }
}
