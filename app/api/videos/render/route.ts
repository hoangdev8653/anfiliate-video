import { access, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const root = process.cwd();
const uploadDirectory = path.join(root, "public", "uploads");
const importDirectory = path.join(root, "public", "imports");
const isolatedDirectory = path.join(root, "public", "isolated");
const facesDirectory = path.join(root, "public", "faces");
const renderDirectory = path.join(root, "public", "renders");
const ffmpegPath = process.env.FFMPEG_PATH || "D:\\tools\\ffmpeg\\ffmpeg.exe";
const WIDTH = 1080;
const HEIGHT = 1920;
const PRODUCT_SECONDS = 1.2;
const SCENE_SECONDS = 2.8;

function localUploadPath(imageUrl: string) {
  const directory = imageUrl.startsWith("/uploads/") ? uploadDirectory : imageUrl.startsWith("/imports/") ? importDirectory : null;
  if (directory) {
    const fileName = path.basename(imageUrl);
    if (!/^[a-zA-Z0-9-]+\.(?:jpe?g|png|webp)$/i.test(fileName)) return null;
    return path.join(directory, fileName);
  }
  const isolated = imageUrl.match(/^\/isolated\/([a-zA-Z0-9-]+)\/([a-zA-Z0-9-]+\.png)$/i);
  if (isolated) return path.join(isolatedDirectory, isolated[1], isolated[2]);
  const face = imageUrl.match(/^\/faces\/([a-zA-Z0-9-]+\.jpg)$/i);
  if (face) return path.join(facesDirectory, face[1]);
  return null;
}

function run(command: string, args: string[]) {
  return new Promise<void>((resolve, reject) => {
    const child = spawn(command, args, { windowsHide: true });
    let errorText = "";
    child.stderr.on("data", (chunk: Buffer) => { errorText += chunk.toString(); });
    child.on("error", reject);
    child.on("close", (code) => code === 0 ? resolve() : reject(new Error(errorText || `FFmpeg exited with code ${code}`)));
  });
}

async function saveProductImage(imageUrl: string, temporaryDirectory: string) {
  const uploadedImage = localUploadPath(imageUrl);
  if (uploadedImage) {
    await access(uploadedImage);
    return uploadedImage;
  }
  const url = new URL(imageUrl);
  if (url.protocol !== "https:") throw new Error("Ảnh sản phẩm không hợp lệ.");
  const response = await fetch(url, {
    headers: {
      "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36",
      accept: "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8",
      referer: "https://shopee.vn/"
    },
    redirect: "follow"
  });
  if (!response.ok) throw new Error("Không thể tải ảnh sản phẩm từ Shopee.");
  const contentType = response.headers.get("content-type") || "";
  if (!contentType.startsWith("image/")) throw new Error("Shopee không trả về ảnh sản phẩm hợp lệ.");
  const image = Buffer.from(await response.arrayBuffer());
  if (!image.length || image.length > 12 * 1024 * 1024) throw new Error("Ảnh sản phẩm quá lớn hoặc rỗng.");
  const extension = contentType.includes("png") ? ".png" : contentType.includes("webp") ? ".webp" : ".jpg";
  const filePath = path.join(temporaryDirectory, `product${extension}`);
  await writeFile(filePath, image);
  return filePath;
}

function escapeText(value: string) {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/'/g, "\\'")
    .replace(/:/g, "\\:")
    .replace(/,/g, "\\,")
    .replace(/%/g, "\\%");
}

export async function POST(request: Request) {
  let temporaryDirectory: string | undefined;
  try {
    const body = await request.json() as { images?: unknown; captions?: unknown; productImage?: unknown };
    if (!Array.isArray(body.images) || body.images.length < 1 || body.images.length > 6 || typeof body.productImage !== "string") {
      return NextResponse.json({ error: "Thiếu ảnh sản phẩm hoặc ảnh cảnh để ghép video." }, { status: 400 });
    }
    const scenePaths = body.images.map((image) => typeof image === "string" ? localUploadPath(image) : null);
    if (scenePaths.some((filePath): filePath is null => !filePath)) {
      return NextResponse.json({ error: "Ảnh cảnh không hợp lệ. Hãy tải ảnh lại từ trang này." }, { status: 400 });
    }
    await Promise.all(scenePaths.map((filePath) => access(filePath!)));
    await mkdir(renderDirectory, { recursive: true });
    temporaryDirectory = await mkdtemp(path.join(os.tmpdir(), "stylo-product-"));
    const productPath = await saveProductImage(body.productImage, temporaryDirectory);
    const captions = Array.isArray(body.captions) ? body.captions.map((caption) => typeof caption === "string" ? caption : "") : [];
    const outputName = `${randomUUID()}.mp4`;
    const outputPath = path.join(renderDirectory, outputName);
    const args = ["-y", "-hide_banner", "-loglevel", "error"];
    for (const scenePath of scenePaths) args.push("-loop", "1", "-t", String(SCENE_SECONDS), "-i", scenePath!);
    for (let index = 0; index < scenePaths.length; index += 1) args.push("-loop", "1", "-t", String(PRODUCT_SECONDS), "-i", productPath);

    const filters: string[] = [];
    const directions = ["left", "right", "top", "bottom", "left", "right"];
    const productStart = scenePaths.length;
    scenePaths.forEach((_scenePath, index) => {
      const source = `[${index}:v]`;
      const product = `[${productStart + index}:v]`;
      const direction = directions[index];
      const progress = "clip(t/0.65\\,0\\,1)";
      const x = direction === "left" ? `-W+W*${progress}` : direction === "right" ? `W-W*${progress}` : "0";
      const y = direction === "top" ? `-H+H*${progress}` : direction === "bottom" ? `H-H*${progress}` : "0";
      const caption = escapeText(captions[index] || `Cảnh ${index + 1}`);

      filters.push(
        `${product}scale=760:760:force_original_aspect_ratio=decrease,format=rgba[product${index}]`,
        `color=c=0xf5f0e8:s=${WIDTH}x${HEIGHT}:d=${PRODUCT_SECONDS},format=rgba[productbg${index}]`,
        `[productbg${index}][product${index}]overlay=(W-w)/2:(H-h)/2:shortest=1,drawtext=font='Arial':text='SẢN PHẨM':fontcolor=0x22201c:fontsize=34:x=(w-text_w)/2:y=145,drawtext=font='Arial':text='${caption}':fontcolor=0x6f675d:fontsize=28:x=(w-text_w)/2:y=1740,format=yuv420p[productclip${index}]`,
        `${source}scale=${WIDTH}:${HEIGHT}:force_original_aspect_ratio=increase,crop=${WIDTH}:${HEIGHT},boxblur=18:2,format=rgba[back${index}]`,
        `${source}scale=${WIDTH}:${HEIGHT}:force_original_aspect_ratio=decrease,format=rgba[front${index}]`,
        `[back${index}][front${index}]overlay=${x}:${y}:shortest=1,drawtext=font='Arial':text='${caption}':fontcolor=white:fontsize=48:borderw=3:bordercolor=black@0.5:x=(w-text_w)/2:y=h-170,format=yuv420p[sceneclip${index}]`
      );
    });
    const orderedClips = scenePaths.map((_scene, index) => `[productclip${index}][sceneclip${index}]`).join("");
    filters.push(`${orderedClips}concat=n=${scenePaths.length * 2}:v=1:a=0,format=yuv420p[outv]`);
    args.push("-filter_complex", filters.join(";"), "-map", "[outv]", "-r", "30", "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-movflags", "+faststart", outputPath);
    await run(ffmpegPath, args);
    return NextResponse.json({ videoUrl: `/renders/${outputName}`, durationSeconds: scenePaths.length * (PRODUCT_SECONDS + SCENE_SECONDS) });
  } catch (error) {
    console.error("Video render failed", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Không thể ghép video." }, { status: 500 });
  } finally {
    if (temporaryDirectory) await rm(temporaryDirectory, { recursive: true, force: true });
  }
}
