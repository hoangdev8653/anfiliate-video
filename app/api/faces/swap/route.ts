import { access, mkdir } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
const root = process.cwd();
const facePython = path.join(root, ".venv-face", "Scripts", "python.exe");
const script = path.join(root, "scripts", "face_swap.py");
const outputDir = path.join(root, "public", "faces");
const isolatedDirectory = path.join(root, "public", "isolated");

function resolveImage(url: string) {
  const match = url.match(/^\/(imports|uploads)\/([a-zA-Z0-9-]+\.(?:jpe?g|png|webp))$/i);
  if (match) return path.join(root, "public", match[1], match[2]);
  const isolated = url.match(/^\/isolated\/([a-zA-Z0-9-]+)\/([a-zA-Z0-9-]+\.png)$/i);
  return isolated ? path.join(isolatedDirectory, isolated[1], isolated[2]) : null;
}
function run(args: string[]) { return new Promise<void>((resolve, reject) => { const child = spawn(facePython, args, { windowsHide: true }); let error = ""; child.stderr.on("data", (chunk: Buffer) => error += chunk); child.on("error", reject); child.on("close", (code) => code === 0 ? resolve() : reject(new Error(error || "Face swap failed."))); }); }

export async function POST(request: Request) {
  try {
    const { images, modelId } = await request.json() as { images?: unknown; modelId?: unknown };
    if (!Array.isArray(images) || !images.length || images.length > 6 || typeof modelId !== "string" || !/^model-0[1-3]$/.test(modelId)) return NextResponse.json({ error: "Dữ liệu thay mặt không hợp lệ." }, { status: 400 });
    const modelPath = path.join(root, "public", "models", `${modelId}.png`);
    await access(modelPath); await mkdir(outputDir, { recursive: true });
    const output: string[] = [];
    for (const image of images) {
      const input = typeof image === "string" ? resolveImage(image) : null;
      if (!input) return NextResponse.json({ error: "Ảnh nguồn không hợp lệ." }, { status: 400 });
      await access(input); const name = `${randomUUID()}.jpg`; await run([script, modelPath, input, path.join(outputDir, name)]); output.push(`/faces/${name}`);
    }
    return NextResponse.json({ images: output });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Không thể thay mặt." }, { status: 500 }); }
}
