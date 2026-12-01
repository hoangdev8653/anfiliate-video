import { access, mkdir } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const root = process.cwd();
const python = path.join(root, ".venv-face", "Scripts", "python.exe");
const script = path.join(root, "scripts", "isolate_people.py");
const outputRoot = path.join(root, "public", "isolated");

function resolveImage(image: string) {
  const match = image.match(/^\/(imports|uploads)\/([a-zA-Z0-9-]+\.(?:jpe?g|png|webp))$/i);
  return match ? path.join(root, "public", match[1], match[2]) : null;
}

function run(args: string[]) {
  return new Promise<string>((resolve, reject) => {
    const child = spawn(python, args, { windowsHide: true });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk: Buffer) => { stdout += chunk.toString(); });
    child.stderr.on("data", (chunk: Buffer) => { stderr += chunk.toString(); });
    child.on("error", reject);
    child.on("close", (code) => code === 0 ? resolve(stdout) : reject(new Error(stderr || "Person isolation failed.")));
  });
}

export async function POST(request: Request) {
  try {
    const { images } = await request.json() as { images?: unknown };
    if (!Array.isArray(images) || !images.length || images.length > 3 || !images.every((image) => typeof image === "string")) {
      return NextResponse.json({ error: "Chọn từ 1 đến 3 ảnh để tách người mẫu." }, { status: 400 });
    }
    await mkdir(outputRoot, { recursive: true });
    const output: string[] = [];
    for (const image of images) {
      const input = resolveImage(image);
      if (!input) return NextResponse.json({ error: "Ảnh nguồn không hợp lệ." }, { status: 400 });
      await access(input);
      const directoryName = randomUUID();
      const directory = path.join(outputRoot, directoryName);
      const result = JSON.parse(await run([script, input, directory])) as { images?: string[] };
      output.push(...(result.images ?? []).map((name) => `/isolated/${directoryName}/${name}`));
    }
    return NextResponse.json({ images: output });
  } catch (error) {
    console.error("Person isolation failed", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Không thể tách người mẫu và nền." }, { status: 500 });
  }
}
